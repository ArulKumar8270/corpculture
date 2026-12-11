import SalesInvoice from "../../models/salesInvoiceModel.js";
import Company from "../../models/companyModel.js";
import Product from "../../models/productModel.js";
import orderModel from "../../models/orderModel.js";
import "../../models/employeeModel.js"; // register Employee for order.employeeId populate
import CommonDetails from "../../models/commonDetailsModel.js";
import Counter from "../../models/counterModel.js";
import { softDeleteById, restoreById, getTrashListQuery, mapWithRecordStatus, TRASH_SUCCESS_MESSAGE, RESTORE_SUCCESS_MESSAGE } from "../../utils/softDelete.js";
import { enrichSendTo } from "../../utils/enrichSendTo.js";
import {
    generateInvoiceNumber,
    isInvoiceType,
    isQuotationType,
    reserveNextSalesInvoiceNumber,
} from "../../utils/invoiceConversionUtil.js";
import { applyCompanyIdFilter, toObjectIdList } from "../../utils/mongoFilterUtils.js";
import { isSentInvoiceSendStatus, sentOrRecordedInvoiceFilter, withoutPaidOrCancelled } from "../../utils/invoiceSendStatusFilter.js";

const buildCompanyUnpaidInvoiceFilter = (companyId) => ({
    companyId,
    invoiceType: { $regex: /^invoice$/i },
    tdsAmount: { $eq: null },
    status: "Unpaid",
});

const applySalesInvoicePopulates = (query) =>
    query
        .populate("companyId")
        .populate({
            path: "products.productId",
            options: { includeDeleted: true },
            populate: { path: "gstType", select: "gstType gstPercentage" },
        })
        .populate({ path: "assignedTo", select: "-password" })
        .populate({
            path: "orderId",
            populate: [
                { path: "employeeId", select: "name userId email" },
                { path: "buyer", select: "name phone email" },
            ],
        });

const formatSalesInvoicePayload = (invoice) => {
    if (!invoice) return invoice;
    const payload =
        typeof invoice.toObject === "function" ? invoice.toObject() : { ...invoice };
    payload.sendTo = enrichSendTo(
        payload.sendTo,
        payload.companyId?.contactPersons
    );
    if (payload.assignedTo && typeof payload.assignedTo === "object") {
        delete payload.assignedTo.password;
    }
    // Fallback display: use order assignee when invoice.assignedTo is missing
    if (!payload.assignedTo && payload.orderId?.employeeId) {
        const emp = payload.orderId.employeeId;
        payload.assignedTo = {
            _id: emp.userId || emp._id,
            name: emp.name || "Assigned on order",
            email: emp.email || "",
            fromOrder: true,
        };
    }
    return payload;
};

/** Persist Assign To from order employee when invoice was saved without it. */
const backfillAssignedToFromOrder = async (invoiceDoc) => {
    if (!invoiceDoc || invoiceDoc.assignedTo || !invoiceDoc.orderId) return invoiceDoc;
    try {
        const order =
            invoiceDoc.orderId?.employeeId != null && typeof invoiceDoc.orderId === "object"
                ? invoiceDoc.orderId
                : await orderModel
                      .findById(invoiceDoc.orderId)
                      .populate("employeeId", "userId name email")
                      .lean();
        const userId = order?.employeeId?.userId;
        if (!userId) return invoiceDoc;
        await SalesInvoice.updateOne(
            {
                _id: invoiceDoc._id,
                $or: [{ assignedTo: null }, { assignedTo: { $exists: false } }],
            },
            { $set: { assignedTo: userId } }
        );
        invoiceDoc.assignedTo = userId;
    } catch (err) {
        console.error("backfillAssignedToFromOrder:", err.message);
    }
    return invoiceDoc;
};

const normalizePaymentContactEmails = (paymentContactEmails, paymentContactEmail) => {
    if (Array.isArray(paymentContactEmails)) {
        return [...new Set(paymentContactEmails.map((e) => String(e ?? "").trim()).filter(Boolean))];
    }
    if (paymentContactEmail !== undefined && paymentContactEmail !== null) {
        const one = String(paymentContactEmail).trim();
        return one ? [one] : [];
    }
    return [];
};

const sumGstPercentFromProduct = (product) => {
    const gstType = product?.gstType;
    if (!Array.isArray(gstType) || !gstType.length) return Number(product?.gstPercentage) || 0;
    return gstType.reduce((sum, g) => sum + (Number(g?.gstPercentage) || 0), 0);
};

const processProductLine = async (item) => {
    if (!item.productId || !item.quantity || item.rate === undefined) {
        throw new Error("Each product must have productId, quantity, and rate.");
    }
    if (isNaN(item.quantity) || item.quantity <= 0) {
        throw new Error(`Invalid quantity for product ${item.productId}.`);
    }
    if (isNaN(item.rate) || item.rate < 0) {
        throw new Error(`Invalid rate for product ${item.productId}.`);
    }

    const catalogProduct = await Product.findById(item.productId).populate("gstType", "gstType gstPercentage");
    if (!catalogProduct) {
        throw new Error(`Product with ID ${item.productId} not found.`);
    }

    const qty = Number(item.quantity);
    const rate = Number(item.rate);
    const totalAmount = item.totalAmount != null ? Number(item.totalAmount) : qty * rate;
    const gstPercentage = item.gstPercentage != null
        ? Number(item.gstPercentage)
        : sumGstPercentFromProduct(catalogProduct);

    return {
        productId: item.productId,
        productName: item.productName || catalogProduct.name,
        quantity: qty,
        rate,
        totalAmount,
        hsn: item.hsn || catalogProduct.hsn || "",
        gstPercentage,
    };
};

const calculateInvoiceTotals = (products, taxFromBody) => {
    const subtotal = products.reduce((sum, item) => sum + Number(item.totalAmount || 0), 0);
    const computedTax = products.reduce((sum, item) => {
        const pct = Number(item.gstPercentage) || 0;
        return sum + (Number(item.totalAmount || 0) * pct) / 100;
    }, 0);
    const tax = taxFromBody !== undefined && taxFromBody !== null ? Number(taxFromBody) : computedTax;
    const grandTotal = subtotal + tax;
    return { subtotal, tax, grandTotal };
};

export const createSalesInvoice = async (req, res) => {
    try {
        const {
            companyId,
            products,
            modeOfPayment,
            bankName,
            transactionDetails,
            chequeDate,
            transferDate,
            companyNamePayment,
            paymentContactEmail,
            paymentContactEmails,
            otherPaymentMode,
            deliveryAddress,
            reference,
            description,
            tax,
            invoiceDate,
            quotationDate,
            movedToInvoiceDate,
            assignedTo,
            sendTo,
            invoiceType,
            orderId,
            paymentAmount,
        } = req.body;

        if (!orderId) {
            return res.status(400).send({
                success: false,
                message: "Order is required for sales invoice/quotation.",
            });
        }

        if (!companyId || !products || products.length === 0 || !modeOfPayment || !deliveryAddress) {
            return res.status(400).send({
                success: false,
                message: "Missing required fields: companyId, products, modeOfPayment, deliveryAddress.",
            });
        }

        let invoiceNumber = null;
        let nextInvoiceCount = null;

        if (invoiceType !== "quotation") {
            const commonDetails = await CommonDetails.findOne({});
            if (!commonDetails) {
                return res.status(500).send({
                    success: false,
                    message: "Global invoice settings not found. Please configure invoice settings first.",
                });
            }

            const globalFormat = commonDetails.globalInvoiceFormat || "";
            const currentCount =
                typeof commonDetails.salesInvoiceCount === "number"
                    ? commonDetails.salesInvoiceCount
                    : parseInt(commonDetails.salesInvoiceCount, 10) || 0;

            nextInvoiceCount = currentCount + 1;
            invoiceNumber = generateInvoiceNumber(nextInvoiceCount, globalFormat);
        }

        const existingCompany = await Company.findById(companyId);
        if (!existingCompany) {
            return res.status(404).send({ success: false, message: "Company not found." });
        }

        const processedProducts = [];
        for (const item of products) {
            try {
                processedProducts.push(await processProductLine(item));
            } catch (err) {
                return res.status(400).send({ success: false, message: err.message });
            }
        }

        const { subtotal, tax: taxAmount, grandTotal } = calculateInvoiceTotals(processedProducts, tax);
        const paymentEmailsNorm = normalizePaymentContactEmails(paymentContactEmails, paymentContactEmail);

        const invoiceData = {
            invoiceNumber,
            companyId,
            products: processedProducts,
            modeOfPayment,
            bankName,
            transactionDetails,
            chequeDate,
            transferDate,
            companyNamePayment,
            paymentContactEmails: paymentEmailsNorm,
            paymentContactEmail: paymentEmailsNorm[0] || "",
            otherPaymentMode,
            deliveryAddress,
            reference,
            description,
            subtotal,
            tax: taxAmount,
            grandTotal,
            invoiceDate: invoiceDate || Date.now(),
            quotationDate: invoiceType === "quotation" ? quotationDate || invoiceDate || Date.now() : quotationDate,
            movedToInvoiceDate,
            sendTo,
            invoiceType,
            paymentAmount,
        };

        if (orderId) invoiceData.orderId = orderId;

        let resolvedAssignedTo =
            assignedTo && assignedTo !== "undefined" && assignedTo !== "null" && String(assignedTo).trim() !== ""
                ? assignedTo
                : null;

        // If order already has an assigned employee, use that user for Assign To
        if (!resolvedAssignedTo && orderId) {
            const order = await orderModel
                .findById(orderId)
                .populate("employeeId", "userId name")
                .lean();
            if (order?.employeeId?.userId) {
                resolvedAssignedTo = order.employeeId.userId;
            }
        }

        if (resolvedAssignedTo) {
            invoiceData.assignedTo = resolvedAssignedTo;
        }

        const newSalesInvoice = new SalesInvoice(invoiceData);
        await newSalesInvoice.save();

        if (invoiceType !== "quotation" && invoiceNumber && nextInvoiceCount !== null) {
            await CommonDetails.findOneAndUpdate({}, { $inc: { salesInvoiceCount: 1 } }, { new: true, upsert: true });
        }

        const populatedInvoice = await applySalesInvoicePopulates(
            SalesInvoice.findById(newSalesInvoice._id)
        );

        res.status(201).send({
            success: true,
            message: "Sales Invoice created successfully",
            salesInvoice: formatSalesInvoicePayload(populatedInvoice),
        });
    } catch (error) {
        console.error("Error in createSalesInvoice:", error);
        res.status(500).send({ success: false, message: "Error in creating sales invoice", error });
    }
};

export const getAllSalesInvoices = async (req, res) => {
    try {
        const {
            fromDate,
            toDate,
            companyName,
            companyId,
            invoiceNumber,
            paymentStatus,
            invoiceType,
            page,
            limit,
            status,
            unpaidSalesInvoices,
            includeCancelled,
            ...otherFilters
        } = req.body;

        let query = {};

        if (status) {
            query.status = withoutPaidOrCancelled(status, {
                includeCancelled: Boolean(includeCancelled),
            });
        }
        if (typeof invoiceType === "string" && invoiceType.trim()) {
            query.invoiceType = { $regex: `^${invoiceType.trim()}$`, $options: "i" };
        }
        if (invoiceNumber) {
            query.invoiceNumber = { $regex: invoiceNumber, $options: "i" };
        }
        if (paymentStatus) {
            query.status = paymentStatus;
        }

        if (companyId != null && companyId !== "") {
            if (!applyCompanyIdFilter(query, companyId)) {
                return res.status(200).send({
                    success: true,
                    message: "No sales invoices found for the specified company.",
                    salesInvoices: [],
                    totalCount: 0,
                });
            }
        }

        if (companyName) {
            const companies = await Company.find({ companyName: { $regex: companyName, $options: "i" } }).select("_id");
            const companyIds = companies.map((company) => company._id);
            if (companyIds.length > 0) {
                query.companyId = { $in: companyIds };
            } else {
                return res.status(200).send({
                    success: true,
                    message: "No sales invoices found for the specified company name.",
                    salesInvoices: [],
                    totalCount: 0,
                });
            }
        }

        if (fromDate || toDate) {
            query.invoiceDate = {};
            if (fromDate) query.invoiceDate.$gte = new Date(fromDate);
            if (toDate) {
                const endOfDay = new Date(toDate);
                endOfDay.setHours(23, 59, 59, 999);
                query.invoiceDate.$lte = endOfDay;
            }
        }

        const unpaidInvoiceIds = toObjectIdList(unpaidSalesInvoices);
        if (unpaidInvoiceIds.length) {
            query._id = { $in: unpaidInvoiceIds };
        } else if (otherFilters._id != null) {
            const explicitIds = toObjectIdList(otherFilters._id);
            if (Array.isArray(otherFilters._id?.$in) && !explicitIds.length) {
                return res.status(200).send({
                    success: true,
                    message: "All sales invoices fetched",
                    salesInvoices: [],
                    totalCount: 0,
                });
            }
            if (explicitIds.length === 1 && !otherFilters._id?.$in) {
                query._id = explicitIds[0];
            } else if (explicitIds.length) {
                query._id = { $in: explicitIds };
            }
        }

        const schemaPaths = SalesInvoice.schema.paths;
        const skipFilterKeys = new Set([
            "companyId",
            "_id",
            "unpaidSalesInvoices",
            "remainderType",
            "remainderMail",
            "ccMails",
            "remainderDates",
            "__v",
        ]);
        for (const key in otherFilters) {
            if (!Object.prototype.hasOwnProperty.call(otherFilters, key)) continue;
            if (skipFilterKeys.has(key)) continue;
            if (!schemaPaths[key]) continue;
            if (unpaidInvoiceIds.length && key === "tdsAmount") continue;
            if (key === "invoiceSendStatus" && isSentInvoiceSendStatus(otherFilters[key])) {
                query.$and = [...(query.$and || []), sentOrRecordedInvoiceFilter()];
                continue;
            }
            query[key] = otherFilters[key];
        }

        const pageNum = Math.max(1, parseInt(page, 10) || 1);
        const hasExplicitLimit = limit !== undefined && limit !== null && limit !== "";
        const limitNum = hasExplicitLimit ? Math.max(1, parseInt(limit, 10) || 10) : 10000;
        const skip = (pageNum - 1) * limitNum;

        const { filter, options } = getTrashListQuery(req, query);
        const totalCount = await SalesInvoice.countDocuments(filter).setOptions(options);

        let salesInvoices = await applySalesInvoicePopulates(
            SalesInvoice.find(filter).setOptions(options)
        )
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limitNum);

        // Backfill Assign To from order for older invoices missing assignedTo
        await Promise.all(
            salesInvoices.map(async (inv) => {
                if (!inv.assignedTo && inv.orderId) {
                    await backfillAssignedToFromOrder(inv);
                }
            })
        );

        // Re-populate assignedTo after backfill
        const needsRefresh = salesInvoices.some(
            (inv) => inv.assignedTo && typeof inv.assignedTo !== "object"
        );
        if (needsRefresh) {
            const ids = salesInvoices.map((inv) => inv._id);
            salesInvoices = await applySalesInvoicePopulates(
                SalesInvoice.find({ _id: { $in: ids } }).setOptions(options)
            ).sort({ createdAt: -1 });
        }

        const formattedInvoices = mapWithRecordStatus(salesInvoices).map((invoice) =>
            formatSalesInvoicePayload(invoice)
        );

        res.status(200).send({
            success: true,
            message: "All sales invoices fetched",
            salesInvoices: formattedInvoices,
            totalCount,
        });
    } catch (error) {
        console.error("Error in getAllSalesInvoices:", error);
        res.status(500).send({ success: false, message: "Error in getting all sales invoices", error });
    }
};

export const getSalesInvoicesAssignedTo = async (req, res) => {
    try {
        const { assignedTo, invoiceType } = req.params;

        if (!assignedTo) {
            return res.status(400).send({
                success: false,
                message: "assignedTo is required",
                errorType: "missingParameter",
            });
        }

        let query = {
            invoiceType: { $regex: new RegExp(`^${String(invoiceType || "").trim()}$`, "i") },
            assignedTo,
            tdsAmount: { $eq: null },
        };

        const salesInvoices = await applySalesInvoicePopulates(
            SalesInvoice.find(query)
        ).sort({ createdAt: -1 });

        const formattedInvoices = mapWithRecordStatus(salesInvoices || []).map((invoice) =>
            formatSalesInvoicePayload(invoice)
        );

        res.status(200).send({
            success: true,
            salesInvoices: formattedInvoices,
        });
    } catch (error) {
        console.error("Error in getSalesInvoicesAssignedTo:", error);
        res.status(500).send({
            success: false,
            message: "Error in getting sales invoices by assignee",
            error,
        });
    }
};

export const getSalesInvoiceById = async (req, res) => {
    try {
        const { id } = req.params;
        const salesInvoice = await applySalesInvoicePopulates(SalesInvoice.findById(id));
        if (!salesInvoice) {
            return res.status(404).send({ success: false, message: "Sales Invoice not found." });
        }

        const invoicePayload = formatSalesInvoicePayload(salesInvoice);
        const companyId = salesInvoice.companyId?._id ?? salesInvoice.companyId;

        let companyPendingInvoicesTotal = 0;
        if (companyId) {
            const [pendingSummary] = await SalesInvoice.aggregate([
                { $match: buildCompanyUnpaidInvoiceFilter(companyId) },
                {
                    $group: {
                        _id: null,
                        total: { $sum: { $ifNull: ["$grandTotal", 0] } },
                    },
                },
            ]);
            companyPendingInvoicesTotal = Number(pendingSummary?.total) || 0;
        }

        res.status(200).send({
            success: true,
            message: "Sales Invoice fetched",
            salesInvoice: invoicePayload,
            companyPendingInvoicesTotal,
        });
    } catch (error) {
        console.error("Error in getSalesInvoiceById:", error);
        res.status(500).send({ success: false, message: "Error in getting sales invoice", error });
    }
};

export const updateSalesInvoice = async (req, res) => {
    try {
        const { id } = req.params;
        const {
            invoiceNumber,
            companyId,
            products,
            modeOfPayment,
            bankName,
            transactionDetails,
            chequeDate,
            pendingAmount,
            tdsAmount,
            paymentAmountType,
            transferDate,
            companyNamePayment,
            paymentContactEmail,
            paymentContactEmails,
            otherPaymentMode,
            deliveryAddress,
            reference,
            description,
            tax,
            status,
            invoiceDate,
            invoiceLink,
            signedInvoiceLink,
            invoiceSendStatus,
            invoiceSentAt,
            quotationDate,
            movedToInvoiceDate,
            assignedTo,
            sendTo,
            invoiceType,
            orderId,
            paymentAmount,
        } = req.body;

        const salesInvoice = await SalesInvoice.findById(id);
        if (!salesInvoice) {
            return res.status(404).send({ success: false, message: "Sales Invoice not found." });
        }

        const isPaymentUpdate =
            pendingAmount !== undefined ||
            tdsAmount !== undefined ||
            paymentAmountType !== undefined ||
            paymentAmount !== undefined ||
            modeOfPayment !== undefined ||
            bankName !== undefined ||
            transactionDetails !== undefined ||
            chequeDate !== undefined ||
            transferDate !== undefined ||
            companyNamePayment !== undefined ||
            otherPaymentMode !== undefined;

        if (isPaymentUpdate && salesInvoice.receiptNumber == null) {
            const counter = await Counter.findOneAndUpdate(
                { key: "salesReceiptNumber" },
                { $inc: { seq: 1 } },
                { new: true, upsert: true }
            ).lean();
            const next = Number(counter?.seq || 0) || 0;
            if (next > 0) salesInvoice.receiptNumber = next;
        }

        const wasQuotation = isQuotationType(salesInvoice.invoiceType);
        const wantsInvoice = isInvoiceType(invoiceType);
        const isMovingToInvoice = wantsInvoice && wasQuotation;

        let finalInvoiceNumber = invoiceNumber;
        if (isMovingToInvoice) {
            try {
                finalInvoiceNumber = await reserveNextSalesInvoiceNumber();
            } catch (reserveError) {
                return res.status(500).send({
                    success: false,
                    message: reserveError.message || "Failed to generate invoice number.",
                });
            }
        }

        if (companyId) {
            const existingCompany = await Company.findById(companyId);
            if (!existingCompany) {
                return res.status(404).send({ success: false, message: "Company not found." });
            }
            salesInvoice.companyId = companyId;
        }

        if (products && products.length > 0) {
            const processedProducts = [];
            for (const item of products) {
                try {
                    processedProducts.push(await processProductLine(item));
                } catch (err) {
                    return res.status(400).send({ success: false, message: err.message });
                }
            }
            salesInvoice.products = processedProducts;
            const totals = calculateInvoiceTotals(processedProducts, tax);
            salesInvoice.subtotal = totals.subtotal;
            salesInvoice.tax = totals.tax;
            salesInvoice.grandTotal = totals.grandTotal;
        } else if (tax !== undefined) {
            const totals = calculateInvoiceTotals(salesInvoice.products, tax);
            salesInvoice.tax = totals.tax;
            salesInvoice.grandTotal = totals.grandTotal;
        }

        if (modeOfPayment) salesInvoice.modeOfPayment = modeOfPayment;
        if (pendingAmount) salesInvoice.pendingAmount = pendingAmount;
        if (tdsAmount) salesInvoice.tdsAmount = tdsAmount;
        if (paymentAmountType) salesInvoice.paymentAmountType = paymentAmountType;
        if (bankName !== undefined) salesInvoice.bankName = bankName;
        if (transactionDetails !== undefined) salesInvoice.transactionDetails = transactionDetails;
        if (chequeDate !== undefined) salesInvoice.chequeDate = chequeDate;
        if (transferDate !== undefined) salesInvoice.transferDate = transferDate;
        if (companyNamePayment !== undefined) salesInvoice.companyNamePayment = companyNamePayment;
        if (paymentContactEmails !== undefined || paymentContactEmail !== undefined) {
            const arr = normalizePaymentContactEmails(
                paymentContactEmails,
                paymentContactEmails === undefined ? paymentContactEmail : undefined
            );
            salesInvoice.paymentContactEmails = arr;
            salesInvoice.paymentContactEmail = arr[0] || "";
        }
        if (otherPaymentMode !== undefined) salesInvoice.otherPaymentMode = otherPaymentMode;
        if (deliveryAddress) salesInvoice.deliveryAddress = deliveryAddress;
        if (reference) salesInvoice.reference = reference;
        if (description) salesInvoice.description = description;
        if (status) salesInvoice.status = status;
        if (invoiceDate !== undefined) salesInvoice.invoiceDate = invoiceDate;
        if (quotationDate) salesInvoice.quotationDate = quotationDate;
        if (movedToInvoiceDate) salesInvoice.movedToInvoiceDate = movedToInvoiceDate;
        if (assignedTo && assignedTo !== "undefined" && assignedTo !== "null" && assignedTo.toString().trim() !== "") {
            salesInvoice.assignedTo = assignedTo;
        }
        if (sendTo) salesInvoice.sendTo = sendTo;
        if (wantsInvoice) salesInvoice.invoiceType = "invoice";
        else if (isQuotationType(invoiceType)) salesInvoice.invoiceType = "quotation";
        else if (invoiceType) salesInvoice.invoiceType = invoiceType;
        if (orderId) salesInvoice.orderId = orderId;
        if (paymentAmount) salesInvoice.paymentAmount = paymentAmount;
        if (finalInvoiceNumber) salesInvoice.invoiceNumber = finalInvoiceNumber;
        if (invoiceLink !== undefined) salesInvoice.invoiceLink = invoiceLink;
        if (signedInvoiceLink !== undefined) salesInvoice.signedInvoiceLink = signedInvoiceLink;
        if (invoiceSendStatus !== undefined) salesInvoice.invoiceSendStatus = invoiceSendStatus;
        if (invoiceSentAt !== undefined) salesInvoice.invoiceSentAt = invoiceSentAt;

        if (isMovingToInvoice) {
            if (!salesInvoice.quotationDate && salesInvoice.invoiceDate) {
                salesInvoice.quotationDate = salesInvoice.invoiceDate;
            }
            salesInvoice.movedToInvoiceDate = new Date();
            salesInvoice.invoiceSendStatus = "NotSent";
            salesInvoice.invoiceSentAt = null;
            salesInvoice.invoiceLink = [];
        }

        await salesInvoice.save();

        const updatedInvoice = await applySalesInvoicePopulates(
            SalesInvoice.findById(salesInvoice._id)
        );

        res.status(200).send({
            success: true,
            message: "Sales Invoice updated successfully",
            salesInvoice: formatSalesInvoicePayload(updatedInvoice),
        });
    } catch (error) {
        console.error("Error in updateSalesInvoice:", error);
        res.status(500).send({ success: false, message: "Error in updating sales invoice", error });
    }
};

export const deleteSalesInvoice = async (req, res) => {
    try {
        const { id } = req.params;
        const salesInvoice = await softDeleteById(SalesInvoice, id, req.user?._id);
        if (!salesInvoice) {
            return res.status(404).send({ success: false, message: "Sales Invoice not found." });
        }
        res.status(200).send({ success: true, message: TRASH_SUCCESS_MESSAGE });
    } catch (error) {
        console.error("Error in deleteSalesInvoice:", error);
        res.status(500).send({ success: false, message: "Error in deleting sales invoice", error });
    }
};

export const restoreSalesInvoice = async (req, res) => {
    try {
        const { id } = req.params;
        const restoredSalesInvoice = await restoreById(SalesInvoice, id);

        if (!restoredSalesInvoice) {
            return res.status(404).send({ success: false, message: "Sales Invoice not found in trash." });
        }

        res.status(200).send({
            success: true,
            message: RESTORE_SUCCESS_MESSAGE,
            salesInvoice: mapWithRecordStatus([restoredSalesInvoice])[0],
        });
    } catch (error) {
        console.error("Error in restoreSalesInvoice:", error);
        res.status(500).send({ success: false, message: "Error in restoring sales invoice", error });
    }
};