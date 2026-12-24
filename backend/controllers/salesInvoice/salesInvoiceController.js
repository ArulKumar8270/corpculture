import SalesInvoice from "../../models/salesInvoiceModel.js";
import Company from "../../models/companyModel.js";
import Product from "../../models/productModel.js";
import orderModel from "../../models/orderModel.js";
import Employee from "../../models/employeeModel.js";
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
import {
    createOrUpdateOrderQuotation,
    findOrderQuotation,
    findOrderQuotationDocument,
    findOrderSalesInvoice,
    normalizeEmails,
    orderInvoicePdfUrl,
    pdfUrlExists,
    quotationDownloadUrl,
    resolveQuotationDownloadUrl,
} from "../../utils/orderQuotationUtil.js";
import { userCanAccessCompany } from "../../utils/companyCreditUtil.js";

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

        if (Number(req.user?.role) === 3) {
            const order = await orderModel.findById(orderId).select("employeeId").lean();
            if (!order || !(await employeeAssignedToOrder(req.user, order))) {
                return res.status(403).send({
                    success: false,
                    message: "You can create invoices or quotations only for orders assigned to you.",
                });
            }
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

        const employee = await Employee.findOne({ userId: assignedTo }).select("_id").lean();
        const assignedOrderIds = employee?._id
            ? (await orderModel.find({ employeeId: employee._id }).select("_id").lean()).map((order) => order._id)
            : [];

        const isTrashList = String(req.query?.status || "").toLowerCase() === "trash";
        let query = {
            invoiceType: { $regex: new RegExp(`^${String(invoiceType || "").trim()}$`, "i") },
            ...(isTrashList ? {} : { tdsAmount: { $eq: null } }),
            $or: [
                { assignedTo },
                ...(assignedOrderIds.length ? [{ orderId: { $in: assignedOrderIds } }] : []),
            ],
        };

        const { filter, options } = getTrashListQuery(req, query);
        const salesInvoices = await applySalesInvoicePopulates(
            SalesInvoice.find(filter).setOptions(options)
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

        if (Number(req.user?.role) === 3) {
            const assignedTo = salesInvoice.assignedTo?._id || salesInvoice.assignedTo;
            const order = salesInvoice.orderId
                ? await orderModel.findById(salesInvoice.orderId).select("employeeId buyer companyId").lean()
                : null;
            const allowed =
                (assignedTo && String(assignedTo) === String(req.user._id)) ||
                (order && (await userCanAccessOrder(req.user, order)));
            if (!allowed) {
                return res.status(403).send({
                    success: false,
                    message: "You can update only invoices or quotations assigned to you.",
                });
            }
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

const employeeAssignedToOrder = async (user, order) => {
    if (!user || !order) return false;
    const emp = await Employee.findOne({ userId: user._id }).select("_id").lean();
    if (!emp?._id) return false;
    const assignedId = order.employeeId?._id || order.employeeId;
    return Boolean(assignedId) && String(assignedId) === String(emp._id);
};

const userCanAccessOrder = async (user, order) => {
    if (!user || !order) return false;
    const role = Number(user.role);
    if (role === 1) return true;
    if (role === 3 && (await employeeAssignedToOrder(user, order))) return true;
    if (order.buyer && String(order.buyer._id || order.buyer) === String(user._id)) return true;
    const companyId = order.companyId?._id || order.companyId;
    if (companyId && (await userCanAccessCompany(user, companyId))) return true;
    return false;
};

const userCanAccessQuotation = async (user, quotation) => {
    if (!user || !quotation) return false;
    const role = Number(user.role);
    if (role === 1) return true;

    const email = String(user.email || "").trim().toLowerCase();
    const sendTo = normalizeEmails(quotation.sendTo);
    if (email && sendTo.includes(email)) return true;

    const assignedTo = quotation.assignedTo?._id || quotation.assignedTo;
    if (role === 3 && assignedTo && String(assignedTo) === String(user._id)) return true;

    const orderId = quotation.orderId?._id || quotation.orderId;
    if (orderId) {
        const order = await orderModel.findById(orderId).select("buyer companyId employeeId").lean();
        if (await userCanAccessOrder(user, order)) return true;
    }

    const companyId = quotation.companyId?._id || quotation.companyId;
    if (companyId && (await userCanAccessCompany(user, companyId))) return true;
    return false;
};

const quotationStillDownloadable = (doc) => {
    if (!doc) return false;
    if (isQuotationType(doc.invoiceType)) return true;
    return Boolean(doc.quotationDate) && !isSentInvoiceSendStatus(doc.invoiceSendStatus);
};

const salesDocDownloadPayload = async (doc) => {
    if (!doc) return { available: false, downloadUrl: "", id: null };
    const downloadUrl = await resolveQuotationDownloadUrl(doc);
    const available = Boolean(downloadUrl) && (await pdfUrlExists(downloadUrl));
    return {
        available,
        downloadUrl: available ? downloadUrl : "",
        id: doc._id,
        invoiceType: doc.invoiceType,
        invoiceNumber: doc.invoiceNumber || "",
        reference: doc.reference || "",
    };
};

export const getMySalesQuotations = async (req, res) => {
    try {
        const orders = await orderModel.find({ buyer: req.user._id }).select("_id companyId").lean();
        const orderIds = orders.map((order) => order._id);
        const email = String(req.user.email || "").trim();
        const accessFilters = [
            ...(orderIds.length ? [{ orderId: { $in: orderIds } }] : []),
            ...(email
                ? [{ sendTo: { $regex: `^${email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } }]
                : []),
        ];

        if (!accessFilters.length) {
            return res.status(200).send({ success: true, quotations: [] });
        }

        const quotations = await applySalesInvoicePopulates(
            SalesInvoice.find({
                $and: [
                    {
                        $or: [
                            { invoiceType: { $regex: /^quotation$/i } },
                            {
                                quotationDate: { $ne: null },
                                invoiceSendStatus: { $not: { $regex: /^sent$/i } },
                            },
                        ],
                    },
                    { $or: accessFilters },
                ],
            }).sort({ createdAt: -1 }).limit(50)
        );

        res.status(200).send({
            success: true,
            quotations: quotations.map((quotation) => {
                const payload = formatSalesInvoicePayload(quotation);
                payload.downloadUrl = quotationDownloadUrl(payload);
                return payload;
            }),
        });
    } catch (error) {
        console.error("Error in getMySalesQuotations:", error);
        res.status(500).send({ success: false, message: "Error fetching quotations" });
    }
};

export const prepareMyQuotationDownload = async (req, res) => {
    try {
        const quotation = await applySalesInvoicePopulates(SalesInvoice.findById(req.params.id));
        if (!quotation || !quotationStillDownloadable(quotation)) {
            return res.status(404).send({ success: false, message: "Quotation not found." });
        }
        if (!(await userCanAccessQuotation(req.user, quotation))) {
            return res.status(403).send({ success: false, message: "You cannot download this quotation." });
        }

        const downloadUrl = await resolveQuotationDownloadUrl(quotation);
        if (!(await pdfUrlExists(downloadUrl))) {
            return res.status(404).send({
                success: false,
                message: "Quotation PDF is not available on cloud yet.",
            });
        }

        res.status(200).send({
            success: true,
            downloadUrl,
            quotationId: quotation._id,
            quotation: formatSalesInvoicePayload(quotation),
        });
    } catch (error) {
        console.error("Error in prepareMyQuotationDownload:", error);
        res.status(500).send({
            success: false,
            message: error.message || "Error preparing quotation download",
        });
    }
};

export const sendOrderQuotation = async (req, res) => {
    try {
        const order = await orderModel.findById(req.params.orderId);
        if (!order) {
            return res.status(404).send({ success: false, message: "Order not found." });
        }
        if (!(await userCanAccessOrder(req.user, order))) {
            return res.status(403).send({ success: false, message: "You cannot send a quotation for this order." });
        }

        const result = await createOrUpdateOrderQuotation(
            order,
            req.body?.sendTo || order.quotationSendTo,
            { send: true }
        );

        res.status(200).send({
            success: true,
            message: result.sent
                ? "Quotation sent to selected users"
                : "Quotation saved. Send can be retried if the email did not go out.",
            quotation: formatSalesInvoicePayload(
                await applySalesInvoicePopulates(SalesInvoice.findById(result.quotation._id))
            ),
            sent: result.sent,
            downloadUrl: await resolveQuotationDownloadUrl(result.quotation),
        });
    } catch (error) {
        console.error("Error in sendOrderQuotation:", error);
        res.status(400).send({
            success: false,
            message: error.message || "Failed to send quotation",
        });
    }
};

export const downloadOrderQuotation = async (req, res) => {
    try {
        const order = await orderModel.findById(req.params.orderId);
        if (!order) {
            return res.status(404).send({ success: false, message: "Order not found." });
        }
        if (!(await userCanAccessOrder(req.user, order))) {
            return res.status(403).send({ success: false, message: "You cannot download a quotation for this order." });
        }

        let quotation = await findOrderQuotationDocument(order._id);
        if (!quotation) {
            const created = await createOrUpdateOrderQuotation(order, order.quotationSendTo, { send: false });
            quotation = created.quotation;
        }

        const downloadUrl = await resolveQuotationDownloadUrl(quotation);
        if (!(await pdfUrlExists(downloadUrl))) {
            return res.status(404).send({
                success: false,
                message: "Quotation PDF is not available on cloud yet.",
            });
        }
        const populated = await applySalesInvoicePopulates(SalesInvoice.findById(quotation._id));
        res.status(200).send({
            success: true,
            downloadUrl,
            quotationId: quotation._id,
            quotation: formatSalesInvoicePayload(populated),
        });
    } catch (error) {
        console.error("Error in downloadOrderQuotation:", error);
        res.status(400).send({
            success: false,
            message: error.message || "Failed to download quotation",
        });
    }
};

export const getMyOrderSalesDocuments = async (req, res) => {
    try {
        const order = await orderModel.findById(req.params.orderId).select("buyer companyId quotationId").lean();
        if (!order) {
            return res.status(404).send({ success: false, message: "Order not found." });
        }
        if (!(await userCanAccessOrder(req.user, order))) {
            return res.status(403).send({ success: false, message: "You cannot download documents for this order." });
        }

        const quotationDoc = await findOrderQuotationDocument(order._id);
        const invoiceDoc = await findOrderSalesInvoice(order._id);
        const quotation = quotationStillDownloadable(quotationDoc)
            ? await salesDocDownloadPayload(quotationDoc)
            : { available: false, downloadUrl: "", id: null };

        let invoice = { available: false, downloadUrl: "", id: null, source: "" };
        if (invoiceDoc) {
            invoice = { ...(await salesDocDownloadPayload(invoiceDoc)), source: "sales" };
        } else {
            const orderPdfUrl = orderInvoicePdfUrl(order._id);
            const available = await pdfUrlExists(orderPdfUrl);
            invoice = {
                available,
                downloadUrl: available ? orderPdfUrl : "",
                id: order._id,
                source: "order",
            };
        }

        res.status(200).send({
            success: true,
            quotation,
            invoice,
        });
    } catch (error) {
        console.error("Error in getMyOrderSalesDocuments:", error);
        res.status(500).send({
            success: false,
            message: error.message || "Error fetching order documents",
        });
    }
};

export const downloadMyOrderQuotation = async (req, res) => {
    try {
        const order = await orderModel.findById(req.params.orderId).select("buyer companyId").lean();
        if (!order) {
            return res.status(404).send({ success: false, message: "Order not found." });
        }
        if (!(await userCanAccessOrder(req.user, order))) {
            return res.status(403).send({ success: false, message: "You cannot download this quotation." });
        }

        const quotation = await findOrderQuotationDocument(order._id);
        if (!quotationStillDownloadable(quotation)) {
            return res.status(404).send({ success: false, message: "Quotation not found." });
        }

        const downloadUrl = await resolveQuotationDownloadUrl(quotation);
        if (!(await pdfUrlExists(downloadUrl))) {
            return res.status(404).send({
                success: false,
                message: "Quotation PDF is not available on cloud yet.",
            });
        }

        res.status(200).send({
            success: true,
            downloadUrl,
            quotationId: quotation._id,
            quotation: formatSalesInvoicePayload(
                await applySalesInvoicePopulates(SalesInvoice.findById(quotation._id))
            ),
        });
    } catch (error) {
        console.error("Error in downloadMyOrderQuotation:", error);
        res.status(500).send({
            success: false,
            message: error.message || "Failed to download quotation",
        });
    }
};

export const downloadMyOrderInvoice = async (req, res) => {
    try {
        const order = await orderModel.findById(req.params.orderId).select("buyer companyId").lean();
        if (!order) {
            return res.status(404).send({ success: false, message: "Order not found." });
        }
        if (!(await userCanAccessOrder(req.user, order))) {
            return res.status(403).send({ success: false, message: "You cannot download this invoice." });
        }

        const invoice = await findOrderSalesInvoice(order._id);
        if (invoice) {
            const downloadUrl = await resolveQuotationDownloadUrl(invoice);
            if (!(await pdfUrlExists(downloadUrl))) {
                return res.status(404).send({
                    success: false,
                    message: "Invoice PDF is not available on cloud yet.",
                });
            }
            return res.status(200).send({
                success: true,
                downloadUrl,
                invoiceId: invoice._id,
                source: "sales",
                invoice: formatSalesInvoicePayload(
                    await applySalesInvoicePopulates(SalesInvoice.findById(invoice._id))
                ),
            });
        }

        const downloadUrl = orderInvoicePdfUrl(order._id);
        if (!(await pdfUrlExists(downloadUrl))) {
            return res.status(404).send({
                success: false,
                message: "Invoice PDF is not available on cloud yet.",
            });
        }

        res.status(200).send({
            success: true,
            downloadUrl,
            invoiceId: order._id,
            source: "order",
        });
    } catch (error) {
        console.error("Error in downloadMyOrderInvoice:", error);
        res.status(500).send({
            success: false,
            message: error.message || "Failed to download invoice",
        });
    }
};