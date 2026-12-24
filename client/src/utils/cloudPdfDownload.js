import axios from "axios";

export const ORDER_INVOICE_PDF_BASE = (
    import.meta.env.VITE_ORDER_INVOICE_R2_BASE ||
    "https://pub-d7041e72c8d44c0b8c69743a057d0b36.r2.dev"
).replace(/\/$/, "");

/** n8n sales invoice/quotation PDFs: {base}/{salesInvoiceId} */
export const SALES_INVOICE_PDF_BASE = (
    import.meta.env.VITE_SALES_INVOICE_R2_BASE ||
    "https://pub-45b5dc7ee2994dce82dabb7972eddf86.r2.dev"
).replace(/\/$/, "");

const pushUniqueUrl = (urls, value) => {
    const url = String(value || "").trim();
    if (url && !urls.includes(url)) urls.push(url);
};

export const getOrderInvoicePdfUrl = (orderId) => {
    const id = String(orderId || "").trim();
    return id ? `${ORDER_INVOICE_PDF_BASE}/${encodeURIComponent(id)}.pdf` : "";
};

export const getSalesDocPdfCandidates = (doc = {}) => {
    const urls = [];
    if (doc?.downloadUrl) pushUniqueUrl(urls, doc.downloadUrl);
    if (Array.isArray(doc?.invoiceLink)) {
        doc.invoiceLink.forEach((link) => pushUniqueUrl(urls, link));
    }
    const id = String(doc?._id || doc?.id || "").trim();
    if (id) {
        pushUniqueUrl(urls, `${SALES_INVOICE_PDF_BASE}/${id}`);
    }
    return urls;
};

const fetchWithTimeout = async (url, options = {}, timeoutMs = 8000) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, { ...options, signal: controller.signal });
    } finally {
        clearTimeout(timer);
    }
};

export const cloudPdfExists = async (url) => {
    if (!url) return false;
    try {
        const head = await fetchWithTimeout(url, { method: "HEAD" });
        if (head.ok) return true;
        if (head.status === 404) return false;
    } catch {
        // CORS or network can block HEAD even when the file exists.
    }
    try {
        const probe = await fetchWithTimeout(url, { method: "GET" });
        return probe.ok;
    } catch {
        return false;
    }
};

export const resolveCloudPdfUrl = async (candidates = []) => {
    for (const url of candidates) {
        if (await cloudPdfExists(url)) return url;
    }
    return "";
};

export const downloadCloudPdf = async (pdfUrl, filename) => {
    if (!pdfUrl) throw new Error("Cloud PDF URL is missing.");
    try {
        const response = await axios.get(pdfUrl, {
            responseType: "blob",
            timeout: 120000,
        });
        const blob = new Blob([response.data], {
            type: response.headers["content-type"] || "application/pdf",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename || "document.pdf";
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        return true;
    } catch {
        window.open(pdfUrl, "_blank", "noopener,noreferrer");
        return false;
    }
};

export const downloadFirstAvailableCloudPdf = async (candidates, filename) => {
    const pdfUrl = await resolveCloudPdfUrl(candidates);
    if (!pdfUrl) {
        throw new Error("PDF is not available on cloud yet.");
    }
    await downloadCloudPdf(pdfUrl, filename);
    return pdfUrl;
};
