import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Box,
    Typography,
    Paper,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    CircularProgress,
    Button,
    TextField,
    FormControl,
    InputLabel,
    Select,
    MenuItem,
    TablePagination,
    Tabs,
    Tab,
} from '@mui/material';
import { useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import axios from 'axios';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import { useAuth } from '../../../context/auth';

const STATE_CODES = {
    'ANDAMAN AND NICOBAR ISLANDS': '35',
    'ANDHRA PRADESH': '37',
    'ARUNACHAL PRADESH': '12',
    ASSAM: '18',
    BIHAR: '10',
    CHANDIGARH: '04',
    CHHATTISGARH: '22',
    'DADRA AND NAGAR HAVELI AND DAMAN AND DIU': '26',
    DELHI: '07',
    GOA: '30',
    GUJARAT: '24',
    HARYANA: '06',
    'HIMACHAL PRADESH': '02',
    'JAMMU AND KASHMIR': '01',
    JHARKHAND: '20',
    KARNATAKA: '29',
    KERALA: '32',
    LADAKH: '38',
    LAKSHADWEEP: '31',
    'MADHYA PRADESH': '23',
    MAHARASHTRA: '27',
    MANIPUR: '14',
    MEGHALAYA: '17',
    MIZORAM: '15',
    NAGALAND: '13',
    ODISHA: '21',
    PUDUCHERRY: '34',
    PUNJAB: '03',
    RAJASTHAN: '08',
    SIKKIM: '11',
    'TAMIL NADU': '33',
    TELANGANA: '36',
    TRIPURA: '16',
    'UTTAR PRADESH': '09',
    UTTARAKHAND: '05',
    'WEST BENGAL': '19',
};

const LINE_HEADERS = [
    'Date',
    'Sales Type',
    'Serial Number',
    'Customer / Shipping Name',
    'Sales Document No',
    'Invoice Number',
    'Customer Details',
    'VAT Number',
    'Exp ID',
    'Exp Form Number',
    'Billing Address',
    'Delivery Address',
    'Delivery Pin Code',
    'Place of Supply State',
    'Buyer State Code',
    'Transport State Code',
    'Docket / LR Number',
    'Vehicle Number',
    'Transporter Name',
    'Agent Name',
    'Item / Product Code',
    'Product / Item Name',
    'Quantity Description',
    'Item Quantity',
    'UOM',
    'Net Quantity',
    'Selling Price',
    'Billing Price',
    'Additional Cost (P&F)',
    'GST / Taxable Value',
    'Discount Amount',
    'Analysis Code',
    'Tax Code Name',
    'Tax Rate %',
    'Total Taxable Value',
    'Invoice Value',
    'Paid Amount',
    'Balance Amount',
];

const DOC_HEADERS = [
    'Date',
    'Serial Number',
    'Sales Type',
    'Description',
    'Sales Document No',
    'Invoice Type or Name',
    'Document Total Price',
    'Add Charge Price',
    'Price Total',
    'Discount Price',
    'Taxable Value',
    'Total Tax',
    'Selling Amount',
    'Value of Spare Parts',
    'Value of Spare Price',
    'Add GST Extra %',
    'Rounding Off',
    'Total Value Amount',
    'Bill of Entry',
    'Shipping Bill Number / Date',
    'GSTIN of Recipient',
    'Customer Contact No',
    'Customer Remarks',
    'Invoice Value',
    'Paid Amount',
    'Balance Amount',
];

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const formatDate = (value) => {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-IN');
};

const stateCodeFromName = (state) => {
    const key = String(state || '')
        .trim()
        .toUpperCase()
        .replace(/\s+/g, ' ');
    if (!key) return '';
    if (STATE_CODES[key]) return STATE_CODES[key];
    const found = Object.keys(STATE_CODES).find((k) => key.includes(k) || k.includes(key));
    return found ? STATE_CODES[found] : '';
};

const extractPin = (text) => {
    const m = String(text || '').match(/\b(\d{6})\b/);
    return m ? m[1] : '';
};

const salesTypeLabel = (invoice) => {
    const t = String(invoice?.invoiceType || '').toLowerCase();
    if (t === 'quotation') return 'Sales Quotation';
    return 'Sales Invoice';
};

const customerName = (invoice) =>
    invoice?.companyId?.companyName ||
    invoice?.orderId?.buyer?.name ||
    invoice?.orderId?.shippingInfo?.address ||
    '';

const customerContact = (invoice) => {
    const fromCompany = invoice?.companyId?.contactPersons?.[0]?.mobile;
    const fromOrder = invoice?.orderId?.shippingInfo?.phoneNo;
    return fromCompany || (fromOrder != null ? String(fromOrder) : '') || '';
};

const placeOfSupply = (invoice) =>
    invoice?.companyId?.state || invoice?.orderId?.shippingInfo?.state || '';

const lineTaxable = (line) => {
    const total = Number(line?.totalAmount) || 0;
    const pct = Number(line?.gstPercentage) || 0;
    if (pct <= 0) return total;
    return total / (1 + pct / 100);
};

const lineGstAmount = (line) => {
    const total = Number(line?.totalAmount) || 0;
    return Math.max(0, total - lineTaxable(line));
};

const taxCodeName = (pct) => {
    const p = Number(pct) || 0;
    if (p <= 0) return '';
    return `GST ${p}%`;
};

/** One Excel/UI row per product line. */
function buildLineDetailRows(invoices) {
    const rows = [];
    let serial = 0;
    for (const inv of invoices || []) {
        const products = Array.isArray(inv?.products) && inv.products.length ? inv.products : [{}];
        const supplyState = placeOfSupply(inv);
        const buyerCode = stateCodeFromName(supplyState);
        const deliveryPin =
            extractPin(inv?.deliveryAddress) ||
            (inv?.orderId?.shippingInfo?.pincode != null
                ? String(inv.orderId.shippingInfo.pincode)
                : '') ||
            inv?.companyId?.pincode ||
            '';

        for (const line of products) {
            serial += 1;
            const qty = Number(line?.quantity) || 0;
            const rate = Number(line?.rate) || 0;
            const lineTotal = Number(line?.totalAmount) || rate * qty;
            const pct = Number(line?.gstPercentage) || 0;
            const taxable = lineTaxable({ ...line, totalAmount: lineTotal, gstPercentage: pct });

            rows.push({
                date: formatDate(inv?.invoiceDate),
                salesType: salesTypeLabel(inv),
                serialNumber: serial,
                customerShippingName: customerName(inv),
                salesDocumentNo: inv?.orderId?.orderReferenceNo || inv?.reference || '',
                invoiceNumber: inv?.invoiceNumber || '',
                customerDetails: customerName(inv),
                vatNumber: inv?.companyId?.gstNo || '',
                expId: '',
                expFormNumber: '',
                billingAddress: inv?.companyId?.billingAddress || '',
                deliveryAddress: inv?.deliveryAddress || '',
                deliveryPinCode: deliveryPin,
                placeOfSupplyState: supplyState,
                buyerStateCode: buyerCode,
                transportStateCode: buyerCode,
                docketLrNumber: '',
                vehicleNumber: '',
                transporterName: '',
                agentName: inv?.assignedTo?.name || inv?.orderId?.employeeId?.name || '',
                itemProductCode: line?.productId?.hsn || line?.hsn || line?.productId?._id || '',
                productItemName: line?.productName || line?.productId?.name || '',
                quantityDescription: qty ? String(qty) : '',
                itemQuantity: qty || '',
                uom: 'NOS',
                netQuantity: qty || '',
                sellingPrice: round2(rate),
                billingPrice: round2(lineTotal),
                additionalCostPf: 0,
                gstTaxableValue: round2(taxable),
                discountAmount: 0,
                analysisCode: '',
                taxCodeName: taxCodeName(pct),
                taxRatePct: pct || '',
                totalTaxableValue: round2(taxable),
                invoiceValue: round2(Number(inv?.grandTotal) || 0),
                paidAmount: round2(inv?.paymentAmount),
                balanceAmount: round2(
                    Math.max(
                        0,
                        (Number(inv?.grandTotal) || 0) -
                            (Number(inv?.paymentAmount) || 0) -
                            (Number(inv?.tdsAmount) || 0)
                    )
                ),
                _status: inv?.status || '',
            });
        }
    }
    return rows;
}

/** One Excel/UI row per invoice document. */
function buildDocumentRows(invoices) {
    return (invoices || []).map((inv, idx) => {
        const subtotal = Number(inv?.subtotal) || 0;
        const tax = Number(inv?.tax) || 0;
        const grand = Number(inv?.grandTotal) || 0;
        const products = Array.isArray(inv?.products) ? inv.products : [];
        const taxableFromLines = products.reduce((s, line) => s + lineTaxable(line), 0);
        const taxFromLines = products.reduce((s, line) => s + lineGstAmount(line), 0);

        return {
            date: formatDate(inv?.invoiceDate),
            serialNumber: idx + 1,
            salesType: salesTypeLabel(inv),
            description: inv?.description || '',
            salesDocumentNo: inv?.orderId?.orderReferenceNo || inv?.reference || '',
            invoiceTypeOrName: inv?.companyId?.invoiceType || salesTypeLabel(inv),
            documentTotalPrice: round2(subtotal),
            addChargePrice: 0,
            priceTotal: round2(subtotal),
            discountPrice: 0,
            taxableValue: round2(taxableFromLines || subtotal),
            totalTax: round2(taxFromLines || tax),
            sellingAmount: round2(grand),
            valueOfSpareParts: 0,
            valueOfSparePrice: 0,
            addGstExtraPct: '',
            roundingOff: round2(grand - (taxableFromLines || subtotal) - (taxFromLines || tax)),
            totalValueAmount: round2(grand),
            billOfEntry: '',
            shippingBillNumberDate: '',
            gstinOfRecipient: inv?.companyId?.gstNo || '',
            customerContactNo: customerContact(inv),
            customerRemarks: inv?.description || '',
            invoiceValue: round2(grand),
            paidAmount: round2(inv?.paymentAmount),
            balanceAmount: round2(Math.max(0, grand - (Number(inv?.paymentAmount) || 0) - (Number(inv?.tdsAmount) || 0))),
            _status: inv?.status || '',
            _invoiceNumber: inv?.invoiceNumber || '',
            _company: customerName(inv),
        };
    });
}

function lineRowToArray(row) {
    return [
        row.date,
        row.salesType,
        row.serialNumber,
        row.customerShippingName,
        row.salesDocumentNo,
        row.invoiceNumber,
        row.customerDetails,
        row.vatNumber,
        row.expId,
        row.expFormNumber,
        row.billingAddress,
        row.deliveryAddress,
        row.deliveryPinCode,
        row.placeOfSupplyState,
        row.buyerStateCode,
        row.transportStateCode,
        row.docketLrNumber,
        row.vehicleNumber,
        row.transporterName,
        row.agentName,
        row.itemProductCode,
        row.productItemName,
        row.quantityDescription,
        row.itemQuantity,
        row.uom,
        row.netQuantity,
        row.sellingPrice,
        row.billingPrice,
        row.additionalCostPf,
        row.gstTaxableValue,
        row.discountAmount,
        row.analysisCode,
        row.taxCodeName,
        row.taxRatePct,
        row.totalTaxableValue,
        row.invoiceValue,
        row.paidAmount,
        row.balanceAmount,
    ];
}

function docRowToArray(row) {
    return [
        row.date,
        row.serialNumber,
        row.salesType,
        row.description,
        row.salesDocumentNo,
        row.invoiceTypeOrName,
        row.documentTotalPrice,
        row.addChargePrice,
        row.priceTotal,
        row.discountPrice,
        row.taxableValue,
        row.totalTax,
        row.sellingAmount,
        row.valueOfSpareParts,
        row.valueOfSparePrice,
        row.addGstExtraPct,
        row.roundingOff,
        row.totalValueAmount,
        row.billOfEntry,
        row.shippingBillNumberDate,
        row.gstinOfRecipient,
        row.customerContactNo,
        row.customerRemarks,
        row.invoiceValue,
        row.paidAmount,
        row.balanceAmount,
    ];
}

function buildSalesReportWorkbook(invoices) {
    const lineRows = buildLineDetailRows(invoices).map(lineRowToArray);
    const docRows = buildDocumentRows(invoices).map(docRowToArray);

    const wb = XLSX.utils.book_new();

    const lineWs = XLSX.utils.aoa_to_sheet([LINE_HEADERS, ...lineRows]);
    lineWs['!cols'] = LINE_HEADERS.map((h) => ({ wch: Math.min(28, Math.max(12, h.length + 2)) }));
    XLSX.utils.book_append_sheet(wb, lineWs, 'Line Details');

    const docWs = XLSX.utils.aoa_to_sheet([DOC_HEADERS, ...docRows]);
    docWs['!cols'] = DOC_HEADERS.map((h) => ({ wch: Math.min(28, Math.max(12, h.length + 2)) }));
    XLSX.utils.book_append_sheet(wb, docWs, 'Document Summary');

    return wb;
}

const headerCellSx = {
    bgcolor: '#0d9488',
    color: '#fff',
    fontWeight: 700,
    whiteSpace: 'nowrap',
    fontSize: '0.75rem',
    py: 1,
};

const SalesInvoiceReport = (props) => {
    const { auth } = useAuth();
    const { companyId: filterCompanyId } = useParams();
    const isQuotation = props?.type === 'quotation';

    const [invoices, setInvoices] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');
    const [companyNameFilter, setCompanyNameFilter] = useState('');
    const [invoiceNumberFilter, setInvoiceNumberFilter] = useState('');
    const [paymentStatusFilter, setPaymentStatusFilter] = useState('');
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [totalCount, setTotalCount] = useState(0);
    const [exporting, setExporting] = useState(false);
    const [viewTab, setViewTab] = useState(0); // 0 = line details, 1 = document summary

    const buildRequestBody = useCallback(
        (
            currentPage,
            currentLimit,
            overrides = {}
        ) => {
            const from = overrides.fromDate !== undefined ? overrides.fromDate : fromDate;
            const to = overrides.toDate !== undefined ? overrides.toDate : toDate;
            const companyName =
                overrides.companyName !== undefined ? overrides.companyName : companyNameFilter;
            const invoiceNumber =
                overrides.invoiceNumber !== undefined ? overrides.invoiceNumber : invoiceNumberFilter;
            const paymentStatus =
                overrides.paymentStatus !== undefined ? overrides.paymentStatus : paymentStatusFilter;

            return {
                invoiceType: isQuotation ? 'quotation' : 'invoice',
                includeCancelled: true,
                ...(from ? { fromDate: from } : {}),
                ...(to ? { toDate: to } : {}),
                ...(filterCompanyId ? { companyId: filterCompanyId } : {}),
                ...(companyName ? { companyName } : {}),
                ...(invoiceNumber ? { invoiceNumber } : {}),
                ...(paymentStatus && !isQuotation ? { paymentStatus } : {}),
                page: currentPage + 1,
                limit: currentLimit,
            };
        },
        [
            isQuotation,
            fromDate,
            toDate,
            filterCompanyId,
            companyNameFilter,
            invoiceNumberFilter,
            paymentStatusFilter,
        ]
    );

    const fetchInvoices = useCallback(
        async (currentPage = page, currentLimit = rowsPerPage, overrides = {}) => {
            if (!auth?.token) {
                setError('Authentication token not available. Please log in.');
                setLoading(false);
                return;
            }
            setLoading(true);
            setError(null);
            try {
                const { data } = await axios.post(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/all`,
                    buildRequestBody(currentPage, currentLimit, overrides),
                    { headers: { Authorization: auth.token } }
                );
                if (data?.success) {
                    setInvoices(data.salesInvoices || []);
                    setTotalCount(data.totalCount ?? data.salesInvoices?.length ?? 0);
                } else {
                    setInvoices([]);
                    setTotalCount(0);
                    setError(data?.message || 'Failed to load sales invoices.');
                }
            } catch (err) {
                console.error(err);
                setInvoices([]);
                setTotalCount(0);
                setError(err.response?.data?.message || 'Failed to load sales invoices.');
            } finally {
                setLoading(false);
            }
        },
        [auth?.token, buildRequestBody, page, rowsPerPage]
    );

    useEffect(() => {
        fetchInvoices(page, rowsPerPage);
    }, [fetchInvoices, page, rowsPerPage]);

    const lineRows = useMemo(() => buildLineDetailRows(invoices), [invoices]);
    const docRows = useMemo(() => buildDocumentRows(invoices), [invoices]);

    const handleFilter = () => {
        setPage(0);
        fetchInvoices(0, rowsPerPage);
    };

    const handleClearFilter = () => {
        setFromDate('');
        setToDate('');
        setCompanyNameFilter('');
        setInvoiceNumberFilter('');
        setPaymentStatusFilter('');
        setPage(0);
        setRowsPerPage(10);
        fetchInvoices(0, 10, {
            fromDate: '',
            toDate: '',
            companyName: '',
            invoiceNumber: '',
            paymentStatus: '',
        });
    };

    const handleExportExcel = async () => {
        if (!auth?.token) {
            toast.error('You must be signed in to export.');
            return;
        }
        if (totalCount === 0) {
            toast.error('No data to export for the current filters.');
            return;
        }
        setExporting(true);
        try {
            const exportLimit = Math.min(Math.max(totalCount, 1), 100000);
            const { data } = await axios.post(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/all`,
                buildRequestBody(0, exportLimit),
                { headers: { Authorization: auth.token } }
            );
            if (!data?.success) {
                toast.error(data?.message || 'Failed to fetch data for export.');
                return;
            }
            const rows = data.salesInvoices || [];
            if (!rows.length) {
                toast.error('No data to export.');
                return;
            }
            const wb = buildSalesReportWorkbook(rows);
            const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
            const blob = new Blob([excelBuffer], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            });
            const prefix = isQuotation ? 'sales_quotations' : 'sales_invoices';
            saveAs(blob, `${prefix}_report_${new Date().toISOString().slice(0, 10)}.xlsx`);
            toast.success(`Exported ${rows.length} invoice(s) (Line Details + Document Summary).`);
        } catch (err) {
            console.error(err);
            toast.error(err.response?.data?.message || err.message || 'Export failed.');
        } finally {
            setExporting(false);
        }
    };

    if (loading && invoices.length === 0) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh' }}>
                <CircularProgress />
            </Box>
        );
    }

    if (error && invoices.length === 0) {
        return (
            <Box sx={{ p: 3, textAlign: 'center', color: 'error.main' }}>
                <Typography variant="h6">Error: {error}</Typography>
                <Button onClick={() => fetchInvoices(page, rowsPerPage)} variant="outlined" sx={{ mt: 2 }}>
                    Retry
                </Button>
            </Box>
        );
    }

    return (
        <Box sx={{ p: 3, bgcolor: 'background.default', minHeight: '100vh' }}>
            <Typography variant="h5" component="h1" gutterBottom sx={{ mb: 3, color: '#019ee3', fontWeight: 'bold' }}>
                {isQuotation ? 'Sales Quotations Report' : 'Sales Invoices Report'}
            </Typography>

            <Paper elevation={3} sx={{ p: 2, borderRadius: '8px', mb: 2 }}>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 2, alignItems: 'center' }}>
                    <TextField
                        label="From Date"
                        type="date"
                        value={fromDate}
                        onChange={(e) => setFromDate(e.target.value)}
                        InputLabelProps={{ shrink: true }}
                        sx={{ width: 200 }}
                    />
                    <TextField
                        label="To Date"
                        type="date"
                        value={toDate}
                        onChange={(e) => setToDate(e.target.value)}
                        InputLabelProps={{ shrink: true }}
                        sx={{ width: 200 }}
                    />
                    <TextField
                        label="Company Name"
                        value={companyNameFilter}
                        onChange={(e) => setCompanyNameFilter(e.target.value)}
                        sx={{ width: 200 }}
                    />
                    <TextField
                        label="Invoice Number"
                        value={invoiceNumberFilter}
                        onChange={(e) => setInvoiceNumberFilter(e.target.value)}
                        sx={{ width: 200 }}
                    />
                    {!isQuotation ? (
                        <FormControl sx={{ width: 200 }}>
                            <InputLabel>Payment Status</InputLabel>
                            <Select
                                value={paymentStatusFilter}
                                label="Payment Status"
                                onChange={(e) => setPaymentStatusFilter(e.target.value)}
                            >
                                <MenuItem value="">All</MenuItem>
                                <MenuItem value="Paid">Paid</MenuItem>
                                <MenuItem value="Unpaid">Unpaid</MenuItem>
                                <MenuItem value="Cancelled">Cancelled</MenuItem>
                            </Select>
                        </FormControl>
                    ) : null}
                    <Button variant="contained" onClick={handleFilter} sx={{ height: 56 }}>
                        Filter
                    </Button>
                    <Button variant="outlined" onClick={handleClearFilter} sx={{ height: 56 }}>
                        Clear Filter
                    </Button>
                    <Button
                        variant="contained"
                        color="success"
                        onClick={handleExportExcel}
                        disabled={exporting || totalCount === 0}
                        sx={{ height: 56 }}
                    >
                        {exporting ? 'Exporting…' : 'Export to Excel'}
                    </Button>
                </Box>

                <Tabs value={viewTab} onChange={(_, v) => setViewTab(v)} sx={{ mb: 1 }}>
                    <Tab label={`Line Details (${lineRows.length})`} />
                    <Tab label={`Document Summary (${docRows.length})`} />
                </Tabs>

                {viewTab === 0 ? (
                    <TableContainer sx={{ maxHeight: '70vh' }}>
                        <Table stickyHeader size="small" sx={{ minWidth: 2400 }}>
                            <TableHead>
                                <TableRow>
                                    {LINE_HEADERS.map((h) => (
                                        <TableCell key={h} sx={headerCellSx}>
                                            {h}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {lineRows.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={LINE_HEADERS.length} align="center" sx={{ py: 3 }}>
                                            No sales line details found.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    lineRows.map((row, idx) => (
                                        <TableRow
                                            key={`${row.invoiceNumber}-${idx}`}
                                            sx={{
                                                bgcolor: row._status === 'Cancelled' ? 'rgba(244,67,54,0.06)' : undefined,
                                            }}
                                        >
                                            {lineRowToArray(row).map((cell, cIdx) => (
                                                <TableCell key={cIdx} sx={{ whiteSpace: 'nowrap', fontSize: '0.75rem' }}>
                                                    {cell === '' || cell == null ? '—' : String(cell)}
                                                </TableCell>
                                            ))}
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </TableContainer>
                ) : (
                    <TableContainer sx={{ maxHeight: '70vh' }}>
                        <Table stickyHeader size="small" sx={{ minWidth: 1800 }}>
                            <TableHead>
                                <TableRow>
                                    {DOC_HEADERS.map((h) => (
                                        <TableCell key={h} sx={headerCellSx}>
                                            {h}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {docRows.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={DOC_HEADERS.length} align="center" sx={{ py: 3 }}>
                                            No sales documents found.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    docRows.map((row, idx) => (
                                        <TableRow
                                            key={`${row._invoiceNumber}-${idx}`}
                                            sx={{
                                                bgcolor: row._status === 'Cancelled' ? 'rgba(244,67,54,0.06)' : undefined,
                                            }}
                                        >
                                            {docRowToArray(row).map((cell, cIdx) => (
                                                <TableCell key={cIdx} sx={{ whiteSpace: 'nowrap', fontSize: '0.75rem' }}>
                                                    {cell === '' || cell == null ? '—' : String(cell)}
                                                </TableCell>
                                            ))}
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </TableContainer>
                )}

                <TablePagination
                    rowsPerPageOptions={[5, 10, 25, 50]}
                    component="div"
                    count={totalCount}
                    rowsPerPage={rowsPerPage}
                    page={page}
                    onPageChange={(_, newPage) => setPage(newPage)}
                    onRowsPerPageChange={(e) => {
                        setRowsPerPage(parseInt(e.target.value, 10));
                        setPage(0);
                    }}
                />
            </Paper>
        </Box>
    );
};

export default SalesInvoiceReport;
