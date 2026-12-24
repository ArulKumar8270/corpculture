import axios from "axios";

const SERVER = () => import.meta.env.VITE_SERVER_URL;

export const PAYMENT_INVOICE_TYPES = ["Sales", "Service", "Rental"];

export const roundMoney = (value) => Math.round((Number(value) || 0) * 100) / 100;

export const invoiceNumberOf = (invoice) =>
    invoice?.invoiceNumber ||
    invoice?.entryNumber ||
    invoice?.rentalInvoiceNumber ||
    invoice?._id ||
    "";

export const invoiceCategoryOf = (invoice) => {
    if (invoice?.invoiceCategory) return invoice.invoiceCategory;
    if (invoice?.entryNumber || invoice?.rentalInvoiceNumber) return "Rental";
    if (invoice?.serviceId) return "Service";
    return "Sales";
};

export const formatPendingInvoiceLabel = (invoice) => {
    const number = invoiceNumberOf(invoice);
    const dateValue = invoice?.invoiceDate || invoice?.entryDate || invoice?.createdAt;
    const date = dateValue ? new Date(dateValue).toLocaleDateString() : "";
    const amount = roundMoney(invoice?.grandTotal ?? invoice?.totalAmount ?? 0);
    return `${invoiceCategoryOf(invoice)} · ${number}${date ? ` · ${date}` : ""} - Rs ${amount}`;
};

const pendingBody = (companyId) => ({
    companyId,
    invoiceType: "invoice",
    tdsAmount: { $eq: null },
    status: { $ne: "Paid" },
    page: 1,
    limit: 10000,
});

export const fetchAllCompanyPendingInvoices = async (companyId, token) => {
    if (!companyId || !token) return [];
    const headers = { Authorization: token };
    const body = pendingBody(companyId);
    const [salesRes, serviceRes, rentalRes] = await Promise.allSettled([
        axios.post(`${SERVER()}/api/v1/sales-invoice/all`, body, { headers }),
        axios.post(`${SERVER()}/api/v1/service-invoice/all`, body, { headers }),
        axios.post(
            `${SERVER()}/api/v1/rental-payment/all`,
            { ...body, invoiceType: undefined },
            { headers }
        ),
    ]);

    const sales =
        salesRes.status === "fulfilled" ? salesRes.value?.data?.salesInvoices || [] : [];
    const service =
        serviceRes.status === "fulfilled" ? serviceRes.value?.data?.serviceInvoices || [] : [];
    const rental =
        rentalRes.status === "fulfilled" ? rentalRes.value?.data?.entries || [] : [];

    return [
        ...sales.map((invoice) => ({ ...invoice, invoiceCategory: "Sales" })),
        ...service.map((invoice) => ({ ...invoice, invoiceCategory: "Service" })),
        ...rental.map((invoice) => ({
            ...invoice,
            invoiceCategory: "Rental",
            grandTotal: invoice.grandTotal ?? invoice.totalAmount ?? 0,
            invoiceDate: invoice.invoiceDate || invoice.entryDate || invoice.createdAt,
        })),
    ];
};

export const paymentUpdateUrl = (invoice) => {
    const category = invoiceCategoryOf(invoice);
    const id = invoice?._id;
    if (category === "Service") return `${SERVER()}/api/v1/service-invoice/update/${id}`;
    if (category === "Rental") return `${SERVER()}/api/v1/rental-payment/${id}`;
    return `${SERVER()}/api/v1/sales-invoice/update/${id}`;
};

export const buildAllocatedInvoicePayload = (invoice, allocatedAmount) => {
    const grandTotal = roundMoney(invoice?.grandTotal ?? invoice?.totalAmount ?? 0);
    const amount = allocatedAmount != null ? roundMoney(allocatedAmount) : grandTotal;
    return {
        invoiceId: invoice._id,
        invoiceNumber: invoiceNumberOf(invoice),
        invoiceCategory: invoiceCategoryOf(invoice),
        amount,
        invoiceDate: invoice?.invoiceDate || invoice?.entryDate || invoice?.createdAt,
        grandTotal,
        tdsAmount: roundMoney(invoice?.tdsAmount || 0),
        pendingAmount: roundMoney(invoice?.pendingAmount || 0),
        paidAmount: amount,
    };
};

export const buildReceiptAllocatedInvoices = ({
    currentInvoice,
    currentInvoicePayment,
    selectedInvoiceIds,
    pendingInvoices,
}) => {
    const current = currentInvoice
        ? [buildAllocatedInvoicePayload(currentInvoice, currentInvoicePayment)]
        : [];
    const allocated = (selectedInvoiceIds || [])
        .map((invId) => (pendingInvoices || []).find((inv) => inv._id === invId))
        .filter(Boolean)
        .map((inv) => buildAllocatedInvoicePayload(inv));
    return [...current, ...allocated];
};

export const buildPaymentReceiptPayload = ({
    invoice,
    paymentForm,
    currentInvoicePayment,
    selectedInvoiceIds,
    pendingInvoices,
}) => ({
    invoiceId: invoice?._id,
    invoice: {
        _id: invoice?._id,
        grandTotal: roundMoney(invoice?.grandTotal ?? invoice?.totalAmount ?? 0),
        invoiceDate: invoice?.invoiceDate || invoice?.entryDate || invoice?.createdAt,
        companyId: invoice?.companyId,
        invoiceNumber: invoiceNumberOf(invoice),
        invoiceCategory: invoiceCategoryOf(invoice),
        tdsAmount: roundMoney(invoice?.tdsAmount || 0),
        pendingAmount: roundMoney(invoice?.pendingAmount || 0),
    },
    payment: {
        modeOfPayment: paymentForm?.modeOfPayment,
        paymentAmount: Number(paymentForm?.paymentAmount) || 0,
        bankName: paymentForm?.bankName,
        transactionDetails: paymentForm?.transactionDetails,
        chequeDate: paymentForm?.chequeDate,
        transferDate: paymentForm?.transferDate,
        paymentContactEmails: [
            ...new Set((paymentForm?.paymentContactEmails || []).map((e) => String(e || "").trim()).filter(Boolean)),
        ],
        otherPaymentMode: paymentForm?.otherPaymentMode,
        paymentAmountType: paymentForm?.paymentAmountType,
        currentInvoicePayment,
    },
    allocatedToInvoices: buildReceiptAllocatedInvoices({
        currentInvoice: invoice,
        currentInvoicePayment,
        selectedInvoiceIds,
        pendingInvoices,
    }),
});
