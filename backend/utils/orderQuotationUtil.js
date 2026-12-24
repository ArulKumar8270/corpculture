import SalesInvoice from "../models/salesInvoiceModel.js";
import Company from "../models/companyModel.js";
import orderModel from "../models/orderModel.js";
import Product from "../models/productModel.js";
import Employee from "../models/employeeModel.js";

export const SALES_INVOICE_N8N_WEBHOOK =
    process.env.SALES_INVOICE_N8N_WEBHOOK ||
    "https://n8n.nicknameinfo.net/webhook/ad34204f-e6d3-4d3e-947d-9a0f0c2cd92b";

/** n8n sales invoice/quotation PDFs: {base}/{salesInvoiceId} */
export const SALES_QUOTATION_DOWNLOAD_BASE = (
    process.env.SALES_QUOTATION_DOWNLOAD_BASE ||
    process.env.SALES_INVOICE_PDF_BASE ||
    "https://pub-45b5dc7ee2994dce82dabb7972eddf86.r2.dev"
).replace(/\/$/, "");

export const ORDER_INVOICE_PDF_BASE = (
    process.env.ORDER_INVOICE_R2_BASE ||
    "https://pub-d7041e72c8d44c0b8c69743a057d0b36.r2.dev"
).replace(/\/$/, "");

const pushUniqueUrl = (urls, value) => {
    const url = String(value || "").trim();
    if (url && !urls.includes(url)) urls.push(url);
};

export const orderInvoicePdfUrl = (orderId) => {
    const id = String(orderId || "").trim();
    return id ? `${ORDER_INVOICE_PDF_BASE}/${id}.pdf` : "";
};

export const salesDocPdfCandidates = (doc = {}) => {
    const urls = [];
    if (Array.isArray(doc?.invoiceLink)) {
        doc.invoiceLink.forEach((link) => pushUniqueUrl(urls, link));
    }
    const id = String(doc?._id || doc?.id || "").trim();
    if (id) {
        pushUniqueUrl(urls, `${SALES_QUOTATION_DOWNLOAD_BASE}/${id}`);
    }
    return urls;
};

export const pdfUrlExists = async (url) => {
    if (!url) return false;
    try {
        const head = await fetch(url, { method: "HEAD" });
        if (head.ok) return true;
        if (head.status === 405 || head.status === 403) {
            const probe = await fetch(url, {
                method: "GET",
                headers: { Range: "bytes=0-0" },
            });
            return probe.ok;
        }
        return false;
    } catch {
        return false;
    }
};

export const resolveExistingPdfUrl = async (candidates = []) => {
    for (const url of candidates) {
        if (await pdfUrlExists(url)) return url;
    }
    return "";
};

export const normalizeEmails = (values) => {
    const raw = Array.isArray(values) ? values : values != null && values !== "" ? [values] : [];
    return [
        ...new Set(
            raw
                .map((value) => String(value || "").trim().toLowerCase())
                .filter((email) => email.includes("@"))
        ),
    ];
};

export const quotationDownloadUrl = (quotation) =>
    salesDocPdfCandidates(quotation)[0] || "";

export const resolveQuotationDownloadUrl = async (quotation) => {
    const candidates = salesDocPdfCandidates(quotation);
    return (await resolveExistingPdfUrl(candidates)) || candidates[0] || "";
};

const formatShippingAddress = (shippingInfo = {}) => {
    if (shippingInfo.deliveryAddress) return String(shippingInfo.deliveryAddress).trim();
    return [
        shippingInfo.address,
        shippingInfo.landmark,
        shippingInfo.city,
        shippingInfo.state,
        shippingInfo.country,
        shippingInfo.pincode != null ? String(shippingInfo.pincode) : "",
    ]
        .map((part) => String(part || "").trim())
        .filter(Boolean)
        .join(", ");
};

const modeOfPaymentFromOrder = (order) => {
    if (order?.paymentMethod === "credit") return "Credit";
    if (order?.paymentMethod === "online") return "Online";
    return "Cash";
};

const orderWantsQuotation = (order) =>
    (order?.products || []).some((item) => Boolean(item?.sendInvoice)) ||
    normalizeEmails(order?.quotationSendTo).length > 0;

const quotationItemsFromOrder = (order) => {
    const products = Array.isArray(order?.products) ? order.products : [];
    const flagged = products.filter((item) => Boolean(item?.sendInvoice));
    return flagged.length ? flagged : products;
};

const buildQuotationProducts = async (order) => {
    const lines = [];
    for (const item of quotationItemsFromOrder(order)) {
        const productId = item.productId;
        const catalog = productId ? await Product.findById(productId).populate("gstType") : null;
        const qty = Number(item.quantity) || 1;
        const rate = Number(item.price) || Number(item.discountPrice) || 0;
        const gstFromCatalog = Array.isArray(catalog?.gstType)
            ? catalog.gstType.reduce((sum, g) => sum + (Number(g?.gstPercentage) || 0), 0)
            : 0;
        const gstPercentage = Number(item.gstPercentage) || gstFromCatalog || 0;
        lines.push({
            productId,
            productName: item.name || catalog?.name || "Product",
            quantity: qty,
            rate,
            totalAmount: rate * qty,
            hsn: catalog?.hsn || "",
            gstPercentage,
        });
    }
    return lines;
};

const companyContactEmails = (company) =>
    normalizeEmails((company?.contactPersons || []).map((person) => person?.email));

export const triggerSalesQuotationSend = async (quotationId) => {
    const response = await fetch(SALES_INVOICE_N8N_WEBHOOK, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            invoiceId: String(quotationId),
            invoiceType: "quotation",
        }),
    });
    if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new Error(text || `Quotation send failed (${response.status})`);
    }
    return true;
};

export const findOrderQuotation = async (orderId) =>
    SalesInvoice.findOne({
        orderId,
        invoiceType: { $regex: /^quotation$/i },
    }).sort({ createdAt: -1 });

export const findOrderSalesInvoice = async (orderId) =>
    SalesInvoice.findOne({
        orderId,
        invoiceType: { $regex: /^invoice$/i },
    }).sort({ createdAt: -1 });

export const findOrderQuotationDocument = async (orderId) => {
    const quotation = await findOrderQuotation(orderId);
    if (quotation) return quotation;
    return SalesInvoice.findOne({
        orderId,
        quotationDate: { $ne: null },
    }).sort({ createdAt: -1 });
};

export const createOrUpdateOrderQuotation = async (order, sendTo = [], options = {}) => {
    if (!order?._id) {
        throw new Error("Order is required to create a quotation");
    }
    if (!order.companyId) {
        throw new Error("Company is required to create a quotation");
    }

    const company = await Company.findById(order.companyId).lean();
    if (!company) {
        throw new Error("Company not found for this order");
    }

    const recipients = normalizeEmails(sendTo).length
        ? normalizeEmails(sendTo)
        : normalizeEmails(order.quotationSendTo).length
            ? normalizeEmails(order.quotationSendTo)
            : companyContactEmails(company);

    if (!recipients.length) {
        throw new Error("Select at least one user to send the quotation");
    }

    const products = await buildQuotationProducts(order);
    if (!products.length) {
        throw new Error("Order has no products for quotation");
    }

    const subtotal = products.reduce((sum, item) => sum + Number(item.totalAmount || 0), 0);
    const tax = products.reduce(
        (sum, item) => sum + (Number(item.totalAmount || 0) * (Number(item.gstPercentage) || 0)) / 100,
        0
    );

    let quotation = await findOrderQuotation(order._id);
    const payload = {
        invoiceType: "quotation",
        orderId: order._id,
        companyId: order.companyId,
        products,
        modeOfPayment: modeOfPaymentFromOrder(order),
        deliveryAddress: formatShippingAddress(order.shippingInfo) || "Delivery address pending",
        reference: order.orderReferenceNo || String(order._id),
        description: `Quotation for order ${order.orderReferenceNo || order._id}`,
        subtotal,
        tax,
        grandTotal: subtotal + tax,
        sendTo: recipients,
        quotationDate: quotation?.quotationDate || new Date(),
        invoiceDate: quotation?.invoiceDate || new Date(),
        status: quotation?.status || "Unpaid",
    };

    if (order.employeeId) {
        const employee = await Employee.findById(order.employeeId._id || order.employeeId)
            .select("userId")
            .lean();
        if (employee?.userId) payload.assignedTo = employee.userId;
    }

    if (quotation) {
        Object.assign(quotation, payload);
        await quotation.save();
    } else {
        quotation = await SalesInvoice.create(payload);
    }

    await orderModel.findByIdAndUpdate(order._id, {
        quotationSendTo: recipients,
        quotationId: quotation._id,
    });

    let sent = false;
    if (options.send !== false) {
        try {
            await triggerSalesQuotationSend(quotation._id);
            quotation.invoiceSendStatus = "Sent";
            quotation.invoiceSentAt = new Date();
            await quotation.save();
            sent = true;
        } catch (error) {
            console.error("Failed to send sales quotation:", error.message);
        }
    }

    return { quotation, sent, recipients };
};

export const createQuotationForPlacedOrder = async (order) => {
    if (!orderWantsQuotation(order) || !order?.companyId) {
        return null;
    }
    try {
        return await createOrUpdateOrderQuotation(order, order.quotationSendTo, { send: true });
    } catch (error) {
        console.error("Auto quotation after order failed:", error.message);
        return { error: error.message };
    }
};
