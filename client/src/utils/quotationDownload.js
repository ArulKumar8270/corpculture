import {
    downloadFirstAvailableCloudPdf,
    getSalesDocPdfCandidates,
} from "./cloudPdfDownload";

export const QUOTATION_DOWNLOAD_BASE =
    "https://pub-45b5dc7ee2994dce82dabb7972eddf86.r2.dev";

export const getQuotationDownloadUrl = (quotation) =>
    getSalesDocPdfCandidates(quotation)[0] || "";

export const downloadQuotation = async (quotation, downloadUrl) => {
    const filename = `quotation-${quotation?.reference || quotation?._id || "download"}.pdf`;
    const candidates = getSalesDocPdfCandidates({
        ...quotation,
        downloadUrl: downloadUrl || quotation?.downloadUrl,
    });
    await downloadFirstAvailableCloudPdf(candidates, filename);
    return "cloud";
};

export const downloadSalesInvoicePdf = async (invoice, downloadUrl) => {
    const filename = `invoice-${invoice?.invoiceNumber || invoice?.reference || invoice?._id || "download"}.pdf`;
    const candidates = getSalesDocPdfCandidates({
        ...invoice,
        downloadUrl: downloadUrl || invoice?.downloadUrl,
    });
    await downloadFirstAvailableCloudPdf(candidates, filename);
    return "cloud";
};
