import React, { useState, useEffect, useMemo } from 'react';
import {
    Box,
    Typography,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Paper,
    CircularProgress,
    IconButton,
    Collapse,
    Button,
    Dialog, // Added Dialog
    DialogTitle, // Added DialogTitle
    DialogContent, // Added DialogContent
    DialogActions, // Added DialogActions
    TextField, // Added TextField
    FormControl, // Added FormControl
    InputLabel, // Added InputLabel
    Select, // Added Select
    MenuItem, // Added MenuItem
    TablePagination,
    Autocomplete, // Added Autocomplete
    Tabs,
    Tab,
} from '@mui/material';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import toast from 'react-hot-toast';
import axios from 'axios';
import { useAuth } from '../../context/auth';
import { useNavigate } from 'react-router-dom'; // Import useNavigate
import UploadFileIcon from '@mui/icons-material/UploadFile';
import LinkIcon from '@mui/icons-material/Link'; // Import LinkIcon
import Stack from '@mui/material/Stack'; // Import Stack for layout
import Chip from '@mui/material/Chip'; // Import Chip for assignedTo UI
import DeleteIcon from '@mui/icons-material/Delete'; // Import DeleteIcon
import EditIcon from '@mui/icons-material/Edit'; // Import EditIcon for reassign
import DownloadIcon from '@mui/icons-material/Download';
import { compareInvoiceNumbers } from '../../utils/functions';

const INVOICE_DOWNLOAD_BASE_URL = 'https://pub-ef65b8bdb5974dd191a466c3120cd6b3.r2.dev';
const PAYMENT_COPY_DOWNLOAD_BASE_URL = 'https://pub-982db31d50054adebd29fa1792b12fb8.r2.dev';
/** n8n: create/send sales invoice or quotation PDF (same pattern as service). */
const SALES_INVOICE_N8N_WEBHOOK =
    'https://n8n.nicknameinfo.net/webhook/ad34204f-e6d3-4d3e-947d-9a0f0c2cd92b';

function invoicePaymentEmailsFromRecord(inv) {
    if (Array.isArray(inv?.paymentContactEmails) && inv.paymentContactEmails.length) {
        return [...new Set(inv.paymentContactEmails.map((e) => String(e || '').trim()).filter(Boolean))];
    }
    const one = String(inv?.paymentContactEmail || '').trim();
    return one ? [one] : [];
}

function deriveInitialPaymentAmount(invoice) {
    const stored = invoice?.paymentAmount;
    const n = stored !== undefined && stored !== null && stored !== '' ? Number(stored) : NaN;
    if (invoice?.status === 'Paid' && (Number.isNaN(n) || n === 0)) {
        return Number(invoice?.grandTotal) || 0;
    }
    if (!Number.isNaN(n)) return n;
    return 0;
}

function paymentCoversGrandTotal(paymentAmt, grandTotal) {
    const p = Number(paymentAmt);
    const g = Number(grandTotal);
    if (Number.isNaN(p) || Number.isNaN(g)) return false;
    return p + 1e-6 >= g;
}

// Row component for each invoice, allowing expansion to show products
function InvoiceRow(props) {
    const { invoice, navigate, invoiceType, invoiceCount } = props;
    const { auth, userPermissions } = useAuth();
    const [open, setOpen] = useState(false);
    const [openPaymentModal, setOpenPaymentModal] = useState(false); // State for payment modal
    const [loading, setLoading] = useState(false);
    const [deletingLink, setDeletingLink] = useState(false); // New state for link deletion loading
    const [companyPendingInvoice, setCompanyPendingInvoice] = useState([])
    const [loadingPendingInvoices, setLoadingPendingInvoices] = useState(false)
    const [selectedInvoiceIds, setSelectedInvoiceIds] = useState([]) // multi-select: invoice IDs to allocate balance to
    const [balanceAmount, setBalanceAmount] = useState(0)
    const [pendingAmount, setPendingAmount] = useState(0)
    const [isInvoiceSend, setInvoiceSend] = useState(false)
    const [openReassignModal, setOpenReassignModal] = useState(false); // State for reassign modal
    const [selectedUserId, setSelectedUserId] = useState(''); // State for selected user in reassign modal
    const [reassigning, setReassigning] = useState(false); // State for reassign loading
    const [companyContactPersons, setCompanyContactPersons] = useState([]);
    const [paymentForm, setPaymentForm] = useState({ // State for payment form data
        modeOfPayment: invoice.modeOfPayment || '',
        bankName: invoice.bankName || '',
        transactionDetails: invoice.transactionDetails || '', // e.g., cheque number, UPI ID
        chequeDate: invoice.chequeDate || '', // New field for Cheque
        transferDate: invoice.transferDate || '', // New field for Bank Transfer/UPI
        companyNamePayment: invoice.companyNamePayment || '', // New field for Cheque/Bank Transfer/UPI
        paymentContactEmails: invoicePaymentEmailsFromRecord(invoice),
        otherPaymentMode: invoice.otherPaymentMode || '', // New field for OTHERS
        paymentAmount: 0, // Single field for amount
        paymentAmountType: '', // Type of amount (TDS or Pending)
        grandTotal: Number(invoice.grandTotal).toFixed(2) || 0,
    });

    const contactsWithEmail = useMemo(() => {
        const seen = new Set();
        const list = [];
        for (const cp of companyContactPersons) {
            const email = (cp?.email || '').trim();
            if (email && !seen.has(email)) {
                seen.add(email);
                list.push(cp);
            }
        }
        return list;
    }, [companyContactPersons]);

    const paymentEmailAutocompleteOptions = useMemo(() => {
        const fromContacts = contactsWithEmail.map((cp) => (cp?.email || '').trim()).filter(Boolean);
        const selected = (paymentForm.paymentContactEmails || []).map((e) => String(e || '').trim()).filter(Boolean);
        return [...new Set([...selected, ...fromContacts])];
    }, [contactsWithEmail, paymentForm.paymentContactEmails]);

    const hasPermission = (key) => {
        return userPermissions.some(p => p.key === key && p.actions.includes('edit')) || auth?.user?.role === 1;
    };

    const handleCancelInvoice = async () => {
        if (!hasPermission("salesInvoice")) {
            toast.error("You do not have permission.");
            return;
        }
        if (invoice?.status === "Cancelled") return;
        if (invoice?.status === "Paid") {
            toast.error("Paid invoice cannot be cancelled.");
            return;
        }
        if (!window.confirm("Cancel this invoice?")) return;

        try {
            const res = await axios.put(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/update/${invoice._id}`,
                { status: "Cancelled", cancelledAt: new Date().toISOString() },
                { headers: { Authorization: auth?.token } }
            );

            if (res.data?.success) {
                toast.success("Invoice cancelled");
                props.onInvoiceUpdate?.({ showCancelled: true });
            } else {
                toast.error(res.data?.message || "Failed to cancel invoice");
            }
        } catch (e) {
            console.error("Cancel invoice failed", e);
            toast.error(e?.response?.data?.message || "Failed to cancel invoice");
        }
    };

    const handleEdit = () => {
        navigate(`../addSalesInvoice/${invoice._id}?invoiceType=${invoiceType}`);
    };

    const handleDownloadInvoice = async () => {
        const candidateUrl =
            Array.isArray(invoice?.invoiceLink) && invoice.invoiceLink.length > 0
                ? invoice.invoiceLink[0]
                : invoice?._id
                    ? `${INVOICE_DOWNLOAD_BASE_URL}/${invoice._id}`
                    : null;

        if (!candidateUrl) {
            toast.error('Invoice id missing');
            return;
        }

        try {
            const res = await fetch(candidateUrl, { method: 'HEAD' });
            if (!res.ok) {
                const msg = 'Already invoice not send please send invoice and download';
                toast.error(msg);
                window.alert(msg);
                return;
            }
            window.open(candidateUrl, '_blank', 'noopener,noreferrer');
        } catch (e) {
            // If HEAD fails (network/CORS), fall back to opening the URL.
            window.open(candidateUrl, '_blank', 'noopener,noreferrer');
        }
    };

    const handleDownloadPaymentCopy = async () => {
        if (!invoice?._id) {
            toast.error('Invoice id missing');
            return;
        }

        const candidateUrl = `${PAYMENT_COPY_DOWNLOAD_BASE_URL}/${invoice._id}`;

        try {
            const res = await fetch(candidateUrl, { method: 'HEAD' });
            if (!res.ok) {
                const msg = 'Payment copy not uploaded';
                toast.error(msg);
                window.alert(msg);
                return;
            }
            window.open(candidateUrl, '_blank', 'noopener,noreferrer');
        } catch (e) {
            window.open(candidateUrl, '_blank', 'noopener,noreferrer');
        }
    };

    const handleUploadSignedInvoice = async (invoiceId, oldSignedLinks) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.pdf,.jpg,.jpeg,.png';

        input.onchange = async (e) => {
            const file = e.target.files[0];
            if (!file) return;

            const formData = new FormData();
            formData.append("file", file);
            try {
                setLoading(true)
                const res = await axios.post(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/auth/upload-file`, formData,
                    {
                        headers: {
                            Authorization: auth?.token
                        },
                    }
                );
                try {
                    const serviceRes = await axios.put(
                        `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/update/${invoiceId}`,
                        {
                            signedInvoiceLink: [...(oldSignedLinks || []), res.data?.fileUrl],
                        },
                        {
                            headers: {
                                Authorization: auth.token,
                            },
                        }
                    );
                    // Optionally, refresh the list or update the specific invoice in state
                } catch (err) {
                    console.error("Upload failed", err);
                }
            } catch (error) {
                console.log(error, "Api error");
            }
            setLoading(false)
            props.onInvoiceUpdate();
        };

        input.click();
    };

    const handleOpenPaymentDetailsModal = async () => {
        const companyId = invoice?.companyId?._id || invoice?.companyId;
        let persons = [];
        if (companyId && auth?.token) {
            try {
                const { data } = await axios.get(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/company/get/${companyId}`,
                    { headers: { Authorization: auth.token } }
                );
                if (data?.success && Array.isArray(data.company?.contactPersons)) {
                    persons = data.company.contactPersons;
                }
            } catch (e) {
                console.error(e);
                toast.error('Could not load company contacts.');
            }
        }
        setCompanyContactPersons(persons);

        const initialPay = deriveInitialPaymentAmount(invoice);
        const grand = Number(invoice.grandTotal) || 0;
        setSelectedInvoiceIds([]);

        if (initialPay < grand) {
            setPendingAmount(grand - initialPay);
            setBalanceAmount(0);
            setCompanyPendingInvoice([]);
            setLoadingPendingInvoices(false);
        } else if (initialPay > grand) {
            setBalanceAmount(initialPay - grand);
            setPendingAmount(0);
            try {
                setLoadingPendingInvoices(true);
                const response = await axios.post(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/all`,
                    {
                        companyId: invoice?.companyId?._id || invoice?.companyId,
                        invoiceType: 'invoice',
                        tdsAmount: { $eq: null },
                        status: { $ne: 'Paid' },
                        page: 1,
                        limit: 10000,
                    },
                    { headers: { Authorization: auth.token } }
                );
                setCompanyPendingInvoice(response.data?.salesInvoices || []);
            } catch (err) {
                console.log(err, 'Api error');
                setCompanyPendingInvoice([]);
            } finally {
                setLoadingPendingInvoices(false);
            }
        } else {
            setPendingAmount(0);
            setBalanceAmount(0);
            setCompanyPendingInvoice([]);
            setLoadingPendingInvoices(false);
        }

        setPaymentForm({
            modeOfPayment: invoice.modeOfPayment || '',
            bankName: invoice.bankName || '',
            transactionDetails: invoice.transactionDetails || '',
            chequeDate: invoice.chequeDate ? new Date(invoice.chequeDate).toISOString().split('T')[0] : '',
            transferDate: invoice.transferDate ? new Date(invoice.transferDate).toISOString().split('T')[0] : '',
            companyNamePayment: invoice.companyNamePayment || '',
            paymentContactEmails: invoicePaymentEmailsFromRecord(invoice),
            otherPaymentMode: invoice.otherPaymentMode || '',
            paymentAmount: initialPay,
            paymentAmountType: invoice.paymentAmountType || '',
            grandTotal: Number(invoice.grandTotal).toFixed(2) || 0,
        });
        setOpenPaymentModal(true);
    };

    const handleClosePaymentDetailsModal = () => {
        setOpenPaymentModal(false);
        setSelectedInvoiceIds([]);
        setCompanyContactPersons([]);
    };

    // Total amount allocated to selected pending invoices
    const selectedAllocatedTotal = companyPendingInvoice
        ?.filter((inv) => selectedInvoiceIds.includes(inv._id))
        .reduce((sum, inv) => sum + Number(inv?.grandTotal || 0), 0) || 0;
    const remainingToAllocate = Math.max(0, (balanceAmount || 0) - selectedAllocatedTotal);

    const togglePendingInvoiceSelection = (pendingInv) => {
        const id = pendingInv._id;
        const amount = Number(pendingInv?.grandTotal || 0);
        setSelectedInvoiceIds((prev) => {
            if (prev.includes(id)) {
                return prev.filter((x) => x !== id);
            }
            const currentTotal = companyPendingInvoice
                ?.filter((inv) => prev.includes(inv._id))
                .reduce((s, inv) => s + Number(inv?.grandTotal || 0), 0) || 0;
            if (currentTotal + amount <= (balanceAmount || 0)) return [...prev, id];
            return prev;
        });
    };

    const handlePaymentFormChange = async (e) => {
        const { name, value } = e.target;
        setPaymentForm(prev => ({ ...prev, [name]: value }));

        if (name === "paymentAmount") {
            setSelectedInvoiceIds([]) // reset allocation when amount changes
            const numVal = Number(value);
            const grand = Number(invoice?.grandTotal);
            if (numVal < grand) {
                let balanceAmount = grand - numVal;
                setPendingAmount(balanceAmount)
                setBalanceAmount(0)
                setCompanyPendingInvoice([])
                setLoadingPendingInvoices(false)
            } else {
                let balanceAmount = numVal - grand;
                setBalanceAmount(balanceAmount)
                setPendingAmount(0)
                try {
                    setLoadingPendingInvoices(true)
                    let response = await axios.post(
                        `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/all`,
                        {
                            companyId: invoice?.companyId?._id || invoice?.companyId,
                            invoiceType: 'invoice',
                            tdsAmount: { $eq: null },
                            status: { $ne: "Paid" },
                            page: 1,
                            limit: 10000,
                        },
                        {
                            headers: {
                                Authorization: auth.token,
                            },
                        }
                    );
                    setCompanyPendingInvoice(response.data?.salesInvoices || [])
                } catch (err) {
                    console.log(err, "Api error")
                    setCompanyPendingInvoice([])
                } finally {
                    setLoadingPendingInvoices(false)
                }
            }

        }

    };

    const buildPaymentPayload = (paymentAmount, isFullPayment = false) => {
        const status = isFullPayment ? "Paid" : "Unpaid";
        const payload = {
            modeOfPayment: paymentForm.modeOfPayment,
            bankName: paymentForm.bankName,
            transactionDetails: paymentForm.transactionDetails,
            chequeDate: paymentForm.chequeDate,
            transferDate: paymentForm.transferDate,
            companyNamePayment: paymentForm.companyNamePayment,
            paymentContactEmails: [...new Set((paymentForm.paymentContactEmails || []).map((e) => String(e || '').trim()).filter(Boolean))],
            paymentContactEmail: (paymentForm.paymentContactEmails || []).map((e) => String(e || '').trim()).filter(Boolean)[0] || '',
            otherPaymentMode: paymentForm.otherPaymentMode,
            paymentAmountType: paymentForm.paymentAmountType,
            paymentAmount: Number(paymentAmount),
            tdsAmount: 0,
            pendingAmount: 0,
            status,
        };
        if (paymentForm.paymentAmountType === 'TDS') {
            payload.tdsAmount = pendingAmount || 0;
        } else if (paymentForm.paymentAmountType === 'Pending') {
            payload.pendingAmount = pendingAmount || 0;
        }
        return payload;
    };

    const handleSavePaymentDetails = async (targetInvoiceIdArg, amountArg) => {
        const isMultiSave = typeof targetInvoiceIdArg === 'string' && amountArg != null;
        try {
            if (isMultiSave) {
                const payload = buildPaymentPayload(amountArg, amountArg >= (companyPendingInvoice?.find((i) => i._id === targetInvoiceIdArg)?.grandTotal || 0));
                await axios.put(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/update/${targetInvoiceIdArg}`,
                    payload,
                    { headers: { Authorization: auth.token } }
                );
                return;
            }

            const gt = Number(paymentForm?.grandTotal) || Number(invoice?.grandTotal) || 0;
            const payNum = Number(paymentForm?.paymentAmount);
            const covers = paymentCoversGrandTotal(payNum, gt);
            const currentInvoicePayment = covers ? gt : payNum;
            const isFullPayment = covers || paymentForm.paymentAmountType === 'TDS';
            const currentPayload = buildPaymentPayload(currentInvoicePayment, isFullPayment);

            await axios.put(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/update/${invoice._id}`,
                currentPayload,
                { headers: { Authorization: auth.token } }
            );

            for (const invId of selectedInvoiceIds) {
                const pendingInv = companyPendingInvoice?.find((i) => i._id === invId);
                const amt = Number(pendingInv?.grandTotal || 0);
                if (amt <= 0) continue;
                await handleSavePaymentDetails(invId, amt);
            }

            handleClosePaymentDetailsModal();
            props.onInvoiceUpdate();

            const allocatedInvoices = (selectedInvoiceIds || []).map((invId) => {
                const inv = companyPendingInvoice?.find((i) => i._id === invId);
                return inv ? { invoiceId: inv._id, amount: Number(inv?.grandTotal || 0), invoiceDate: inv?.invoiceDate, grandTotal: inv?.grandTotal } : null;
            }).filter(Boolean);

            const n8nPayload = {
                invoiceId: invoice._id,
                invoice: {
                    _id: invoice._id,
                    grandTotal: invoice.grandTotal,
                    invoiceDate: invoice.invoiceDate,
                    companyId: invoice.companyId,
                    invoiceNumber: invoice.invoiceNumber,
                },
                payment: {
                    modeOfPayment: paymentForm.modeOfPayment,
                    paymentAmount: Number(paymentForm.paymentAmount) || 0,
                    bankName: paymentForm.bankName,
                    transactionDetails: paymentForm.transactionDetails,
                    chequeDate: paymentForm.chequeDate,
                    transferDate: paymentForm.transferDate,
                    companyNamePayment: paymentForm.companyNamePayment,
                    paymentContactEmails: [...new Set((paymentForm.paymentContactEmails || []).map((e) => String(e || '').trim()).filter(Boolean))],
                    otherPaymentMode: paymentForm.otherPaymentMode,
                    paymentAmountType: paymentForm.paymentAmountType,
                    currentInvoicePayment: currentInvoicePayment,
                },
                allocatedToInvoices: allocatedInvoices,
            };

            toast.success('Payment updated.');
        } catch (error) {
            console.error('Error updating payment details:', error);
        }
    };

    const handleUpdateInvoiceCount = async () => {
        try {
            // The backend endpoint automatically increments by 1
            const { data } = await axios.put(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/common-details/increment-invoice`,
                {},
                {
                    headers: {
                        Authorization: auth.token,
                    },
                }
            );
            if (data?.success) {
                // Refresh the invoice count after incrementing
                fetchInvoicesCount();
            }
        } catch (error) {
            console.error('Error updating invoice count:', error);
        }
    }

    // Helper function to generate invoice number based on format
    const generateInvoiceNumber = (invoiceCount, format) => {
        if (!format || format.trim() === '') {
            return invoiceCount.toString();
        }

        // Get current date for year replacement
        const currentDate = new Date();
        const currentYear = currentDate.getFullYear();
        const currentYearShort = currentYear.toString().slice(-2);
        const nextYearShort = (currentYear + 1).toString().slice(-2);
        const yearRange = `${currentYearShort}-${nextYearShort}`;
        const fullYearRange = `${currentYear}-${currentYear + 1}`;

        // Replace date/year patterns in the format
        let processedFormat = format;
        
        // Replace year patterns (e.g., "26-27" with current year range like "26-27")
        processedFormat = processedFormat.replace(/\d{2}-\d{2}/g, yearRange); // Replace YY-YY pattern
        processedFormat = processedFormat.replace(/\d{4}-\d{4}/g, fullYearRange); // Replace YYYY-YYYY pattern
        
        // Also handle single year patterns
        processedFormat = processedFormat.replace(/\b\d{2}\b/g, (match) => {
            const num = parseInt(match);
            if (num >= 20 && num <= 99) {
                return currentYearShort;
            }
            return match;
        });
        processedFormat = processedFormat.replace(/\b\d{4}\b/g, (match) => {
            const num = parseInt(match);
            if (num >= 2000 && num <= 2099) {
                return currentYear.toString();
            }
            return match;
        });

        // Extract the last number sequence (sequential number part)
        const lastNumberMatch = processedFormat.match(/(\d+)(?!.*\d)/);
        
        if (lastNumberMatch) {
            const numberDigits = lastNumberMatch[1].length;
            const prefix = processedFormat.substring(0, processedFormat.lastIndexOf(lastNumberMatch[1]));
            const formattedNumber = invoiceCount.toString().padStart(numberDigits, '0');
            return prefix + formattedNumber;
        }
        
        // Fallback: append count to processed format
        return processedFormat + invoiceCount.toString().padStart(5, '0');
    };

    const onMoveToInvoice = async (status) => {
        try {
            const payload = {
                invoiceType: status,
                quotationDate: invoice.invoiceDate || invoice.quotationDate,
                invoiceDate: new Date().toISOString(),
                movedToInvoiceDate: new Date(),
                invoiceSendStatus: "NotSent",
                invoiceSentAt: null,
                invoiceLink: [],
            };

            const res = await axios.put(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/update/${invoice._id}`,
                payload,
                {
                    headers: {
                        Authorization: auth.token,
                    },
                }
            );

            if (res.data?.success) {
                // Invoice count is now incremented automatically by the backend
                // DO NOT call handleUpdateInvoiceCount() - backend handles it
                props.onInvoiceUpdate();
                alert(res.data.message || 'Moved to invoice successfully!');
            } else {
                alert(res.data?.message || 'Failed to update move quotation details.');
            }
        } catch (error) {
            console.error('Error updating status details:', error);
            alert(error.response?.data?.message || 'Failed to move quotation to invoice.');
        }
    }

    const onSendInvoice = async (invoice) => {
        setInvoiceSend(true);
        try {
            // Clear old link before generating a new file (same as service)
            try {
                await axios.put(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/update/${invoice?._id}`,
                    { invoiceSendStatus: 'NotSent', invoiceSentAt: null, invoiceLink: [] },
                    { headers: { Authorization: auth?.token } }
                );
            } catch {
                // ignore - webhook still can run
            }

            const res = await axios.post(SALES_INVOICE_N8N_WEBHOOK, {
                invoiceId: invoice?._id,
                invoiceType: invoice?.invoiceType || invoiceType,
            });

            if (res) {
                try {
                    await axios.put(
                        `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/update/${invoice?._id}`,
                        {
                            invoiceSendStatus: 'Sent',
                            invoiceSentAt: new Date().toISOString(),
                        },
                        { headers: { Authorization: auth?.token } }
                    );
                } catch (e) {
                    // webhook already triggered
                }
                toast.success(
                    `${invoiceType === 'quotation' ? 'Quotation' : 'Invoice'} send triggered`
                );
                props.onInvoiceUpdate();
            }
        } catch (webhookError) {
            console.error('Error triggering sales invoice webhook:', webhookError);
            toast.error('Failed to trigger webhook for sales invoice/quotation.');
        } finally {
            setInvoiceSend(false);
        }
    };

    const handleDeleteInvoiceLink = async (invoiceId, linkToDelete) => {
        if (!window.confirm("Are you sure you want to delete this invoice link?")) {
            return;
        }
        const fileName = linkToDelete.split("/").pop();
        const res = await axios.post(
            `${import.meta.env.VITE_SERVER_URL}/api/v1/auth/delete-file/${fileName}`,
            {
                headers: {
                    Authorization: auth?.token
                },
            }
        );
        try {
            setDeletingLink(true);
            const updatedLinks = invoice.invoiceLink.filter(link => link !== linkToDelete);

            const res = await axios.put(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/update/${invoiceId}`,
                {
                    invoiceLink: updatedLinks,
                },
                {
                    headers: {
                        Authorization: auth.token,
                    },
                }
            );

            if (res.data?.success) {
                props.onInvoiceUpdate(); // Refresh the list
            } else {
                toast.error(res.data?.message || 'Failed to delete invoice link.');
            }
        } catch (error) {
            toast.error('Error deleting invoice link.');
        } finally {
            setDeletingLink(false);
        }
    };

    const handleOpenReassignModal = () => {
        setSelectedUserId(invoice?.assignedTo?._id || '');
        setOpenReassignModal(true);
    };

    const handleCloseReassignModal = () => {
        setOpenReassignModal(false);
        setSelectedUserId('');
    };

    const handleReassign = async () => {
        if (!selectedUserId) {
            toast.error('Please select a user to assign.');
            return;
        }
        try {
            setReassigning(true);
            const res = await axios.put(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/update/${invoice._id}`,
                {
                    assignedTo: selectedUserId,
                },
                {
                    headers: {
                        Authorization: auth.token,
                    },
                }
            );

            if (res.data?.success) {
                toast.success('Invoice reassigned successfully!');
                handleCloseReassignModal();
                props.onInvoiceUpdate(); // Refresh the list
            } else {
                toast.error(res.data?.message || 'Failed to reassign invoice.');
            }
        } catch (error) {
            console.error('Error reassigning invoice:', error);
            toast.error('Error reassigning invoice.');
        } finally {
            setReassigning(false);
        }
    };

    return (
        <>
            <TableRow sx={{ '& > *': { borderBottom: 'unset' } }}>
                <TableCell>
                    <IconButton
                        aria-label="expand row"
                        size="small"
                        onClick={() => setOpen(!open)}
                    >
                        {open ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
                    </IconButton>
                </TableCell>
                {invoiceType === "invoice" ? (
                    <TableCell component="th" scope="row">
                        {invoice.invoiceNumber}
                    </TableCell>
                ) : null}
                <TableCell>{invoice.companyId?.companyName || 'N/A'}</TableCell>
                <TableCell>{invoice.orderRef || invoice.orderId?.orderReferenceNo || '-'}</TableCell>
                <TableCell>{invoice.modeOfPayment}</TableCell>
                <TableCell>{invoice.deliveryAddress}</TableCell>
                <TableCell align="right">{invoice.grandTotal.toFixed(2)}</TableCell>
                <TableCell>
                    {(() => {
                        const isCancelled = invoice?.status === "Cancelled";
                        const isInvoiceSent =
                            invoice?.invoiceSendStatus === "Sent" ||
                            !!invoice?.invoiceSentAt;

                        const hasPaymentDetails =
                            (Number(invoice?.paymentAmount) || 0) > 0 ||
                            !!invoice?.paymentAmountType ||
                            (Number(invoice?.pendingAmount) || 0) > 0 ||
                            (Number(invoice?.tdsAmount) || 0) > 0 ||
                            !!invoice?.bankName ||
                            !!invoice?.transactionDetails ||
                            !!invoice?.chequeDate ||
                            !!invoice?.transferDate ||
                            !!invoice?.companyNamePayment ||
                            !!invoice?.otherPaymentMode;

                        const hasSignedCopy =
                            Array.isArray(invoice?.signedInvoiceLink) &&
                            invoice.signedInvoiceLink.length > 0;

                        const sentLabel = invoiceType === "quotation"
                            ? (isInvoiceSent ? "Quotation Sent" : "Quotation Not Sent")
                            : (isInvoiceSent ? "Invoice Sent" : "Invoice Not Sent");

                        return (
                            <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
                                {isCancelled ? (
                                    <Chip label="Cancelled" size="small" color="error" />
                                ) : null}
                                <Chip
                                    label={sentLabel}
                                    size="small"
                                    color={isInvoiceSent ? "success" : "error"}
                                />
                                {invoiceType !== 'quotation' ? (
                                    <Chip
                                        label={
                                            hasPaymentDetails
                                                ? "Payment Details Updated"
                                                : "Payment Details Not Updated"
                                        }
                                        size="small"
                                        color={hasPaymentDetails ? "success" : "error"}
                                    />
                                ) : null}
                                <Chip
                                    label={
                                        hasSignedCopy
                                            ? "Signed Copy Uploaded"
                                            : "Signed Copy Not Uploaded"
                                    }
                                    size="small"
                                    color={hasSignedCopy ? "success" : "error"}
                                />
                            </Box>
                        );
                    })()}
                </TableCell>
                {/* <TableCell>{invoice.status}</TableCell> */}
                <TableCell>{new Date(invoice.invoiceDate).toLocaleDateString()}</TableCell>
                <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        {invoice?.assignedTo?.name ||
                        invoice?.orderId?.employeeId?.name ? (
                            <Chip
                                label={
                                    invoice.assignedTo?.name ||
                                    invoice.orderId?.employeeId?.name
                                }
                                size="small"
                                color="primary"
                                variant="outlined"
                            />
                        ) : (
                            'N/A'
                        )}
                        {hasPermission("salesInvoice") && (
                            <IconButton
                                size="small"
                                onClick={handleOpenReassignModal}
                                sx={{ ml: 0.5 }}
                                title="Reassign"
                            >
                                <EditIcon fontSize="small" />
                            </IconButton>
                        )}
                    </Box>
                </TableCell>
                <TableCell>
                    {hasPermission("salesInvoice") ? <Button variant="outlined" size="small" sx={{ mr: 1 }} onClick={handleEdit}>Edit</Button> : null}
                    <Button
                        variant="outlined"
                        size="small"
                        sx={{ my: 1, mr: 1 }}
                        startIcon={<DownloadIcon />}
                        onClick={handleDownloadInvoice}
                    >
                        Download {invoiceType === "quotation" ? "Quotation" : "Invoice"}
                    </Button>
                    <Button variant="outlined" size="small" sx={{ my: 1 }} onClick={() => onSendInvoice(invoice)} > {isInvoiceSend ? <CircularProgress size={24} /> : `Send ${invoiceType === "quotation" ? "Quotation" : "Invoice"}`}</Button>
                    {invoiceType === "quotation" ? <Button variant="outlined" size="small" sx={{ my: 1 }} onClick={() => onMoveToInvoice("invoice")}>Move to invoice</Button>
                        : null}
                    {!invoice?.tdsAmount && invoiceType !== "quotation" ? (
                        <>
                            <Button variant="outlined" size="small" sx={{ my: 1 }} onClick={handleOpenPaymentDetailsModal}>
                                Update Payment Details
                            </Button>
                            <IconButton
                                size="small"
                                sx={{ ml: 0.5 }}
                                title="Download Payment Copy"
                                onClick={handleDownloadPaymentCopy}
                            >
                                <DownloadIcon fontSize="small" />
                            </IconButton>
                        </>
                    ) : null}
                    <Button
                        variant="contained"
                        sx={{ bgcolor: '#28a745', '&:hover': { bgcolor: '#218838' } }}
                        startIcon={<UploadFileIcon />}
                        onClick={() => handleUploadSignedInvoice(invoice?._id, invoice?.signedInvoiceLink)}
                        disabled={loading}
                    >
                        {loading ? <CircularProgress size={24} /> : 'Upload Signed Copy'}
                    </Button>
                    {hasPermission("salesInvoice") ? (
                        <Button
                            variant="outlined"
                            color="error"
                            size="small"
                            sx={{ ml: 1, my: 1 }}
                            disabled={invoice?.status === "Cancelled" || invoice?.status === "Paid"}
                            onClick={handleCancelInvoice}
                        >
                            Cancel
                        </Button>
                    ) : null}
                    {invoice.companyId && (
                        <Button
                            variant="outlined"
                            size="small"
                            sx={{ ml: 1, my: 1 }}
                            onClick={() => navigate('/admin/dashboard/activity-log', { state: { preselectedCompany: typeof invoice.companyId === 'object' ? invoice.companyId : { _id: invoice.companyId } } })}
                        >
                           Petrol Form
                        </Button>
                    )}
                </TableCell>
            </TableRow>
            <TableRow>
                <TableCell style={{ paddingBottom: 0, paddingTop: 0 }} colSpan={9}>
                    <Collapse in={open} timeout="auto" unmountOnExit>
                        <Box sx={{ margin: 1 }}>
                            <Typography variant="h6" gutterBottom component="div">
                                {invoiceType === "invoice" ? "Invoices" : "Quotations"} Links
                            </Typography>
                            <Stack direction="row" spacing={1} flexWrap="wrap"> {/* Use Stack for layout */}
                                {
                                    invoice.invoiceLink?.map((link, index) => (
                                        <Box key={index} sx={{ display: 'flex', alignItems: 'center', my: 0.5 }}>
                                            <Button
                                                variant="outlined"
                                                size="small"
                                                startIcon={<LinkIcon />}
                                                href={link}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                            >
                                                Invoice {index + 1}
                                            </Button>
                                            {hasPermission("salesInvoice") && ( // Only show delete if user has permission
                                                <IconButton
                                                    aria-label={`delete invoice link ${index + 1}`}
                                                    size="small"
                                                    onClick={() => handleDeleteInvoiceLink(invoice._id, link)}
                                                    disabled={deletingLink} // Disable during deletion
                                                    sx={{ ml: 0.5 }}
                                                >
                                                    {deletingLink ? <CircularProgress size={16} /> : <DeleteIcon fontSize="small" />}
                                                </IconButton>
                                            )}
                                        </Box>
                                    ))
                                }
                            </Stack>

                            <Typography variant="h6" gutterBottom component="div" sx={{ mt: 2 }}>
                                Signed Copy Links
                            </Typography>
                            <Stack direction="row" spacing={1} flexWrap="wrap">
                                {(invoice.signedInvoiceLink || []).map((link, index) => (
                                    <Box key={index} sx={{ display: 'flex', alignItems: 'center', my: 0.5 }}>
                                        <Button
                                            variant="outlined"
                                            size="small"
                                            startIcon={<LinkIcon />}
                                            href={link}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                        >
                                            Signed {index + 1}
                                        </Button>
                                        {hasPermission("salesInvoice") && (
                                            <IconButton
                                                aria-label={`delete signed link ${index + 1}`}
                                                size="small"
                                                onClick={async () => {
                                                    if (!window.confirm("Are you sure you want to delete this signed copy link?")) return;
                                                    try {
                                                        setDeletingLink(true);
                                                        const fileName = link.split("/").pop();
                                                        await axios.post(
                                                            `${import.meta.env.VITE_SERVER_URL}/api/v1/auth/delete-file/${fileName}`,
                                                            {
                                                                headers: { Authorization: auth?.token },
                                                            }
                                                        );
                                                        const updated = (invoice.signedInvoiceLink || []).filter((l) => l !== link);
                                                        await axios.put(
                                                            `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/update/${invoice._id}`,
                                                            { signedInvoiceLink: updated },
                                                            { headers: { Authorization: auth.token } }
                                                        );
                                                        props.onInvoiceUpdate();
                                                    } catch (e) {
                                                        toast.error("Failed to delete signed copy link.");
                                                    } finally {
                                                        setDeletingLink(false);
                                                    }
                                                }}
                                                disabled={deletingLink}
                                                sx={{ ml: 0.5 }}
                                            >
                                                {deletingLink ? <CircularProgress size={16} /> : <DeleteIcon fontSize="small" />}
                                            </IconButton>
                                        )}
                                    </Box>
                                ))}
                            </Stack>
                        </Box>
                    </Collapse>
                </TableCell>
            </TableRow>
            <TableRow>
                <TableCell style={{ paddingBottom: 0, paddingTop: 0 }} colSpan={9}>
                    <Collapse in={open} timeout="auto" unmountOnExit>
                        <Box sx={{ margin: 1 }}>
                            {/* Date Information */}
                            {invoice.invoiceType === 'invoice' && (invoice.quotationDate || invoice.movedToInvoiceDate) && (
                                <Box sx={{ mb: 2, p: 2, bgcolor: 'background.paper', borderRadius: 1 }}>
                                    <Typography variant="subtitle2" gutterBottom>
                                        Date Information:
                                    </Typography>
                                    {invoice.quotationDate && (
                                        <Typography variant="body2" color="text.secondary">
                                            Quotation Date: {new Date(invoice.quotationDate).toLocaleDateString()}
                                        </Typography>
                                    )}
                                    {invoice.movedToInvoiceDate && (
                                        <Typography variant="body2" color="text.secondary">
                                            Moved to Invoice Date: {new Date(invoice.movedToInvoiceDate).toLocaleDateString()}
                                        </Typography>
                                    )}
                                </Box>
                            )}
                            <Typography variant="h6" gutterBottom component="div">
                                Products
                            </Typography>
                            <Table size="small" aria-label="products">
                                <TableHead>
                                    <TableRow>
                                        <TableCell>Product Name</TableCell>
                                        {/* <TableCell>SKU</TableCell> */}
                                        <TableCell>HSN</TableCell>
                                        <TableCell align="right">Quantity</TableCell>
                                        <TableCell align="right">Rate</TableCell>
                                        <TableCell align="right">Total Amount</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {invoice.products.map((product) => {
                                        // Get product name with fallback for different structures
                                        const productName = product.productId?.productName?.name || 
                                                           product.productId?.productName?.productName?.name || 
                                                           product.productId?.productName?.productName?.productName || 
                                                           product.productName || 
                                                           'N/A';
                                        
                                        return (
                                            <TableRow key={product?.productId?._id || product._id}>
                                                <TableCell component="th" scope="row">
                                                    {productName}
                                                </TableCell>
                                                {/* <TableCell>{product.productId?.sku || 'N/A'}</TableCell> */}
                                                <TableCell>{product.productId?.hsn || 'N/A'}</TableCell>
                                                <TableCell align="right">{product.quantity}</TableCell>
                                                <TableCell align="right">{product.rate.toFixed(2)}</TableCell>
                                                <TableCell align="right">{product.totalAmount.toFixed(2)}</TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        </Box>
                    </Collapse>
                </TableCell>
            </TableRow>

            {/* Payment Details Update Modal */}
            <Dialog open={openPaymentModal} onClose={handleClosePaymentDetailsModal}>
                <DialogTitle>Payment Details (RS: {invoice.grandTotal})</DialogTitle>
                <DialogContent>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                        Invoice company: {invoice.companyId?.companyName || 'N/A'}
                    </Typography>
                    <Autocomplete
                        multiple
                        freeSolo
                        options={paymentEmailAutocompleteOptions}
                        value={paymentForm.paymentContactEmails || []}
                        onChange={(event, newValue) => {
                            const cleaned = [...new Set(newValue.map((v) => String(v || '').trim()).filter(Boolean))];
                            setPaymentForm((prev) => ({ ...prev, paymentContactEmails: cleaned }));
                        }}
                        getOptionLabel={(option) => option}
                        filterSelectedOptions
                        renderOption={(props, option) => {
                            const cp = contactsWithEmail.find((c) => (c?.email || '').trim() === option);
                            const label = cp
                                ? `${cp.name || 'Contact'} — ${option}${cp.mobile ? ` (${cp.mobile})` : ''}`
                                : option;
                            return (
                                <li {...props} key={option}>
                                    {label}
                                </li>
                            );
                        }}
                        renderTags={(value, getTagProps) =>
                            value.map((option, index) => (
                                <Chip variant="outlined" label={option} {...getTagProps({ index })} key={`${option}-${index}`} />
                            ))
                        }
                        renderInput={(params) => (
                            <TextField
                                {...params}
                                margin="normal"
                                size="small"
                                label="Contact persons (email)"
                                placeholder={contactsWithEmail.length ? 'Pick contacts or type email, Enter to add' : 'Type email, Enter to add'}
                                helperText="Multi-select company contacts and/or add any email; all are saved on this invoice."
                            />
                        )}
                    />
                    <FormControl fullWidth margin="normal" size="small">
                        <InputLabel id="mode-of-payment-label">Mode Of Payment</InputLabel>
                        <Select
                            labelId="mode-of-payment-label"
                            id="modeOfPayment"
                            name="modeOfPayment"
                            value={paymentForm.modeOfPayment}
                            onChange={handlePaymentFormChange}
                            label="Mode Of Payment"
                        >
                            <MenuItem value="">--select Payment Mode--</MenuItem>
                            <MenuItem value="CHEQUE">CHEQUE</MenuItem>
                            <MenuItem value="BANK TRANSFER">BANK TRANSFER</MenuItem>
                            <MenuItem value="CASH">CASH</MenuItem>
                            <MenuItem value="OTHERS">OTHERS</MenuItem>
                            <MenuItem value="UPI">UPI</MenuItem>
                        </Select>
                    </FormControl>

                    {paymentForm.modeOfPayment === 'CHEQUE' && (
                        <>
                            <TextField
                                fullWidth
                                margin="normal"
                                label="Cheque Number"
                                name="transactionDetails"
                                value={paymentForm.transactionDetails}
                                onChange={handlePaymentFormChange}
                                size="small"
                            />
                            <TextField
                                fullWidth
                                margin="normal"
                                label="Cheque Date"
                                name="chequeDate"
                                type="date"
                                value={paymentForm.chequeDate}
                                onChange={handlePaymentFormChange}
                                size="small"
                                InputLabelProps={{ shrink: true }}
                            />
                            <TextField
                                fullWidth
                                margin="normal"
                                label="Bank Name"
                                name="bankName"
                                value={paymentForm.bankName}
                                onChange={handlePaymentFormChange}
                                size="small"
                            />
                            <TextField
                                fullWidth
                                margin="normal"
                                label="Company Name"
                                name="companyNamePayment"
                                value={paymentForm.companyNamePayment}
                                onChange={handlePaymentFormChange}
                                size="small"
                            />
                        </>
                    )}
                    {paymentForm.modeOfPayment === 'BANK TRANSFER' && (
                        <>
                            <TextField
                                fullWidth
                                margin="normal"
                                label="Transaction ID"
                                name="transactionDetails"
                                value={paymentForm.transactionDetails}
                                onChange={handlePaymentFormChange}
                                size="small"
                            />
                            <TextField
                                fullWidth
                                margin="normal"
                                label="Transfer Date"
                                name="transferDate"
                                type="date"
                                value={paymentForm.transferDate}
                                onChange={handlePaymentFormChange}
                                size="small"
                                InputLabelProps={{ shrink: true }}
                            />
                            <TextField
                                fullWidth
                                margin="normal"
                                label="Bank Name"
                                name="bankName"
                                value={paymentForm.bankName}
                                onChange={handlePaymentFormChange}
                                size="small"
                            />
                            <TextField
                                fullWidth
                                margin="normal"
                                label="Company Name"
                                name="companyNamePayment"
                                value={paymentForm.companyNamePayment}
                                onChange={handlePaymentFormChange}
                                size="small"
                            />
                        </>
                    )}
                    {paymentForm.modeOfPayment === 'UPI' && (
                        <>
                            <TextField
                                fullWidth
                                margin="normal"
                                label="UPI ID"
                                name="transactionDetails"
                                value={paymentForm.transactionDetails}
                                onChange={handlePaymentFormChange}
                                size="small"
                            />
                            <TextField
                                fullWidth
                                margin="normal"
                                label="Company Name"
                                name="companyNamePayment"
                                value={paymentForm.companyNamePayment}
                                onChange={handlePaymentFormChange}
                                size="small"
                            />
                            <TextField
                                fullWidth
                                margin="normal"
                                label="Transfer Date"
                                name="transferDate"
                                type="date"
                                value={paymentForm.transferDate}
                                onChange={handlePaymentFormChange}
                                size="small"
                                InputLabelProps={{ shrink: true }}
                            />
                        </>
                    )}
                    {paymentForm.modeOfPayment === 'OTHERS' && (
                        <TextField
                            fullWidth
                            margin="normal"
                            label="Other Payment Mode"
                            name="otherPaymentMode"
                            value={paymentForm.otherPaymentMode}
                            onChange={handlePaymentFormChange}
                            size="small"
                        />
                    )}
                    {/* New: Single Amount Field, shown only if a type is selected */}
                    <TextField
                        fullWidth
                        margin="normal"
                        label={`Amount`}
                        name="paymentAmount"
                        type="number"
                        value={paymentForm.paymentAmount}
                        onChange={handlePaymentFormChange}
                        size="small"
                    />

                    {(loadingPendingInvoices || (companyPendingInvoice?.length > 0 && balanceAmount > 0)) && (
                        <>
                            {balanceAmount > 0 && (
                                <>
                                    <p>Previous Invoice Balance - Rs {balanceAmount.toFixed(2)}</p>
                                    {!loadingPendingInvoices && (
                                        <>
                                            <p><strong>Allocated to selected invoices - Rs {selectedAllocatedTotal.toFixed(2)}</strong></p>
                                            {remainingToAllocate > 0 && (
                                                <p style={{ color: '#666' }}>Remaining to allocate - Rs {remainingToAllocate.toFixed(2)} (select more invoices so total equals balance)</p>
                                            )}
                                            {remainingToAllocate === 0 && selectedInvoiceIds.length > 0 && (
                                                <p style={{ color: 'green' }}>Amount fully allocated.</p>
                                            )}
                                        </>
                                    )}
                                </>
                            )}
                            <FormControl fullWidth margin="normal" size="small">
                                <InputLabel id="select-pending-invoices-label" shrink>Select Pending Invoices</InputLabel>
                                <Box sx={{ mt: 1, maxHeight: 220, overflow: 'auto', border: '1px solid #ccc', borderRadius: 1, p: 1, minHeight: 56 }}>
                                    {loadingPendingInvoices ? (
                                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1, py: 2 }}>
                                            <CircularProgress size={22} />
                                            <Typography variant="body2" color="text.secondary">Loading pending invoices...</Typography>
                                        </Box>
                                    ) : (
                                        companyPendingInvoice
                                            ?.filter((pendingInv) => pendingInv._id !== invoice._id)
                                            .map((pendingInv) => {
                                                const invAmount = Number(pendingInv?.grandTotal || 0);
                                                const canSelect = invAmount <= remainingToAllocate || selectedInvoiceIds.includes(pendingInv._id);
                                                return (
                                                    <Box
                                                        key={pendingInv._id}
                                                        onClick={() => canSelect && togglePendingInvoiceSelection(pendingInv)}
                                                        sx={{
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            gap: 1,
                                                            py: 0.5,
                                                            px: 1,
                                                            cursor: canSelect ? 'pointer' : 'not-allowed',
                                                            bgcolor: selectedInvoiceIds.includes(pendingInv._id) ? 'action.selected' : 'transparent',
                                                            borderRadius: 1,
                                                        }}
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            checked={selectedInvoiceIds.includes(pendingInv._id)}
                                                            onChange={() => {}}
                                                            disabled={!canSelect}
                                                        />
                                                        <span>{new Date(pendingInv.invoiceDate).toLocaleDateString()} - Rs {pendingInv?.grandTotal}</span>
                                                    </Box>
                                                );
                                            })
                                    )}
                                </Box>
                            </FormControl>
                        </>
                    )}

                    {/* New: Amount Type Selector */}
                    {pendingAmount > 0 && (
                        <FormControl fullWidth margin="normal" size="small">
                            <InputLabel id="payment-amount-type-label">Amount Type</InputLabel>
                            <Select
                                labelId="payment-amount-type-label"
                                id="paymentAmountType"
                                name="paymentAmountType"
                                value={paymentForm.paymentAmountType}
                                onChange={handlePaymentFormChange}
                                label="Amount Type"
                            >
                                <MenuItem value="">--select Amount Type--</MenuItem>
                                <MenuItem value="TDS">TDS Amount</MenuItem>
                                <MenuItem value="Pending">Pending Amount</MenuItem>
                            </Select>
                        </FormControl>)}


                    {/* For CASH, no specific additional fields are added here */}

                </DialogContent>
                <DialogActions>
                    <Button onClick={handleClosePaymentDetailsModal} color="primary">
                        Close
                    </Button>
                    <Button
                        onClick={() => handleSavePaymentDetails()}
                        color="primary"
                        variant="contained"
                    >
                        Save changes
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Reassign Modal */}
            <Dialog open={openReassignModal} onClose={handleCloseReassignModal}>
                <DialogTitle>Reassign Invoice</DialogTitle>
                <DialogContent>
                    <FormControl fullWidth margin="normal" size="small">
                        <InputLabel id="reassign-user-label">Select User</InputLabel>
                        <Select
                            labelId="reassign-user-label"
                            id="selectedUserId"
                            name="selectedUserId"
                            value={selectedUserId}
                            onChange={(e) => setSelectedUserId(e.target.value)}
                            label="Select User"
                        >
                            <MenuItem value="">--Select User--</MenuItem>
                            {props.users?.map((user) => (
                                <MenuItem key={user._id} value={user._id}>
                                    {user.name} {user.email ? `(${user.email})` : ''}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                </DialogContent>
                <DialogActions>
                    <Button onClick={handleCloseReassignModal} color="primary">
                        Cancel
                    </Button>
                    <Button 
                        onClick={handleReassign} 
                        color="primary" 
                        variant="contained"
                        disabled={reassigning || !selectedUserId}
                    >
                        {reassigning ? <CircularProgress size={24} /> : 'Reassign'}
                    </Button>
                </DialogActions>
            </Dialog>
        </>
    );
}

const SalesInvoiceList = (props) => {
    const [invoices, setInvoices] = useState([]);
    const [invoiceCount, setInvoiceCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState(''); // New state for search term
    const [orderRefFilter, setOrderRefFilter] = useState('');
    const [employeeFilter, setEmployeeFilter] = useState('');
    const [companyFilter, setCompanyFilter] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [users, setUsers] = useState([]); // State for users list
    const [page, setPage] = useState(0); // Pagination state
    const [rowsPerPage, setRowsPerPage] = useState(10); // Pagination state
    const [listTab, setListTab] = useState(0); // 0 = Active, 1 = Cancelled
    const { auth, userPermissions } = useAuth();
    const navigate = useNavigate(); // Initialize useNavigate

    // Options for filter dropdowns, derived from current invoices
    const orderRefs = React.useMemo(() => {
        const titles = invoices
            ?.map((inv) => (typeof inv.orderId === 'object' && inv.orderId?.orderReferenceNo) ? inv.orderId.orderReferenceNo : null)
            .filter(Boolean) || [];
        return [...new Set(titles)].sort();
    }, [invoices]);

    const employeeNames = React.useMemo(() => {
        const names = invoices
            ?.map((inv) => inv.assignedTo?.name)
            .filter(Boolean) || [];
        return [...new Set(names)].sort();
    }, [invoices]);

    const companyNames = React.useMemo(() => {
        const names = invoices
            ?.map((inv) => inv.companyId?.companyName)
            .filter(Boolean) || [];
        return [...new Set(names)].sort();
    }, [invoices]);

    const statuses = React.useMemo(() => {
        const sts = invoices
            ?.map((inv) => inv.status)
            .filter(Boolean) || [];
        return [...new Set(sts)].sort();
    }, [invoices]);

    const fetchInvoices = async () => {
        try {
            setLoading(true);
            let response;
            if (auth?.user?.role === 3) {
                response = await axios.post(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/assignedTo/${auth?.user?._id}/${props?.invoice}`,
                    {},
                    {
                        headers: {
                            Authorization: auth.token,
                        },
                    }
                );
            } else {
                // For 'all' invoices, the backend now expects filters in the request body. Use high limit so all records load (client-side pagination).
                response = await axios.post(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/all`,
                    {
                        invoiceType: props?.invoice,
                        // includeCancelled: backend must not strip Cancelled when rewriting $ne/$nin Paid filters.
                        includeCancelled: true,
                        ...(props?.invoice === 'invoice'
                            ? { tdsAmount: { $eq: null }, status: { $ne: 'Paid' } }
                            : {}),
                        page: 1,
                        limit: 10000,
                    },
                    {
                        headers: {
                            Authorization: auth.token,
                        },
                    }
                );
            }

            if (response.data?.success) {
                setInvoices(response.data.salesInvoices || []);
                fetchInvoicesCount();
            } else {
                setInvoices([]);
            }
        } catch (error) {
            console.error("Error fetching sales invoices:", error);
            setInvoices([]);
        } finally {
            setLoading(false);
        }
    };

    const fetchInvoicesCount = async () => {
        try {
            const { data } = await axios.get(`${import.meta.env.VITE_SERVER_URL}/api/v1/common-details`, {
                headers: {
                    Authorization: auth.token,
                },
            });
            if (data?.success) {
                setInvoiceCount((data.commonDetails?.salesInvoiceCount || 0) + 1);
            } else {
                alert(data?.message || 'Failed to fetch sales invoices.');
            }
        } catch (error) {
            console.error("Error fetching sales invoices:", error);
        }
    };

    const fetchUsers = async () => {
        try {
            const employeeRes = await axios.get(`${import.meta.env.VITE_SERVER_URL}/api/v1/employee/all`, {
                headers: {
                    Authorization: auth.token,
                },
            });

            if (!employeeRes.data?.success) {
                setUsers([]);
                return;
            }

            const employees = employeeRes.data.employees || [];
            const userIdSet = new Set(
                employees
                    .map((emp) => emp?.userId)
                    .filter(Boolean)
                    .map((id) => String(id))
            );

            if (userIdSet.size === 0) {
                setUsers([]);
                return;
            }

            const userRes = await axios.get(`${import.meta.env.VITE_SERVER_URL}/api/v1/auth/all-users`, {
                headers: {
                    Authorization: auth.token,
                },
            });

            const allUsers = userRes.data?.users || [];
            const filteredUsers = allUsers.filter((user) => userIdSet.has(String(user._id)));
            setUsers(filteredUsers);
        } catch (error) {
            console.error("Error fetching users:", error);
            toast.error("Failed to fetch users.");
            setUsers([]);
        }
    };

    useEffect(() => {
        fetchInvoices();
        fetchUsers();
    }, [auth.token, props?.invoice]);

    // Filter invoices based on filters + search term
    const filteredInvoices = useMemo(() => {
        const filtered = (invoices || []).filter((invoice) => {
            // Apply dropdown filters first
            const invOrderRef = typeof invoice.orderId === 'object' && invoice.orderId?.orderReferenceNo ? invoice.orderId.orderReferenceNo : null;
            if (orderRefFilter && invOrderRef !== orderRefFilter) return false;
            if (employeeFilter && invoice.assignedTo?.name !== employeeFilter) return false;
            if (companyFilter && invoice.companyId?.companyName !== companyFilter) return false;
            if (statusFilter && invoice.status !== statusFilter) return false;

            const lowerCaseSearchTerm = searchTerm.toLowerCase();
            if (!lowerCaseSearchTerm) return true;

            return (
                invoice?.invoiceNumber?.toLowerCase()?.includes(lowerCaseSearchTerm) ||
                invoice.companyId?.companyName.toLowerCase().includes(lowerCaseSearchTerm) ||
                invoice.modeOfPayment.toLowerCase().includes(lowerCaseSearchTerm) ||
                invoice?.status?.toLowerCase().includes(lowerCaseSearchTerm) ||
                new Date(invoice.invoiceDate).toLocaleDateString().toLowerCase().includes(lowerCaseSearchTerm)
            );
        });

        if (props?.invoice === 'invoice') {
            return filtered.sort((a, b) => compareInvoiceNumbers(a.invoiceNumber, b.invoiceNumber));
        }

        return filtered;
    }, [invoices, orderRefFilter, employeeFilter, companyFilter, statusFilter, searchTerm, props?.invoice]);

    const activeInvoices = useMemo(
        () =>
            (filteredInvoices || []).filter(
                (inv) => inv?.status !== "Cancelled" && inv?.status !== "Paid"
            ),
        [filteredInvoices]
    );
    const cancelledInvoices = useMemo(
        () => (filteredInvoices || []).filter((inv) => inv?.status === "Cancelled"),
        [filteredInvoices]
    );
    const displayedInvoices = listTab === 1 ? cancelledInvoices : activeInvoices;

    const handleInvoiceUpdate = (opts) => {
        if (opts?.showCancelled) setListTab(1);
        fetchInvoices();
    };

    // Reset page to 0 when search term or filters change
    useEffect(() => {
        setPage(0);
    }, [searchTerm, orderRefFilter, employeeFilter, companyFilter, statusFilter]);
    useEffect(() => {
        setPage(0);
    }, [listTab]);

    // Pagination handlers
    const handleChangePage = (event, newPage) => {
        setPage(newPage);
    };

    const handleChangeRowsPerPage = (event) => {
        setRowsPerPage(parseInt(event.target.value, 10));
        setPage(0); // Reset to first page when changing rows per page
    };

    if (loading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }}>
                <CircularProgress />
            </Box>
        );
    }

    return (
        <Box sx={{ p: 3, bgcolor: 'background.default', minHeight: '100vh' }} className='w-[92%]'>
            <div className='flex justify-between items-center flex-wrap gap-2 mb-3'>
                <Typography variant="h5" component="h1" sx={{ color: '#019ee3', fontWeight: 'bold' }}>
                    Sales {props?.invoice === "invoice" ? "Invoices" : "Quotations"}
                </Typography>
                <Button
                    variant="contained"
                    color="primary"
                    onClick={() =>
                        navigate(
                            `../addSalesInvoice?invoiceType=${props?.invoice === "quotation" ? "quotation" : "invoice"}`
                        )
                    }
                    sx={{ bgcolor: '#019ee3', '&:hover': { bgcolor: '#017bb3' } }}
                >
                    Create New {props?.invoice === "quotation" ? "Quotation" : "Invoice"}
                </Button>
            </div>
            {/* Filters + Search */}

            <>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 2,width: '95%' }}>
                    <FormControl size="small" sx={{ minWidth: 200 }}>
                        <InputLabel id="order-ref-filter-label">Order Ref</InputLabel>
                        <Select
                            labelId="order-ref-filter-label"
                            label="Order Ref"
                            value={orderRefFilter}
                            onChange={(e) => setOrderRefFilter(e.target.value)}
                        >
                            <MenuItem value="">
                                <em>All</em>
                            </MenuItem>
                            {orderRefs.map((title) => (
                                <MenuItem key={title} value={title}>
                                    {title}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>

                    <FormControl size="small" sx={{ minWidth: 200 }}>
                        <InputLabel id="employee-filter-label">Employee</InputLabel>
                        <Select
                            labelId="employee-filter-label"
                            label="Employee"
                            value={employeeFilter}
                            onChange={(e) => setEmployeeFilter(e.target.value)}
                        >
                            <MenuItem value="">
                                <em>All</em>
                            </MenuItem>
                            {employeeNames.map((name) => (
                                <MenuItem key={name} value={name}>
                                    {name}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>

                    <Autocomplete
                        size="small"
                        options={['', ...companyNames]}
                        value={companyFilter || ''}
                        onChange={(event, newValue) => setCompanyFilter(newValue || '')}
                        getOptionLabel={(option) => option === '' ? 'All' : option}
                        isOptionEqualToValue={(option, value) => option === value}
                        sx={{ minWidth: 200 }}
                        renderInput={(params) => (
                            <TextField
                                {...params}
                                label="Company"
                                variant="outlined"
                                placeholder="Search company..."
                            />
                        )}
                        noOptionsText="No companies found"
                    />

                    <FormControl size="small" sx={{ minWidth: 160 }}>
                        <InputLabel id="status-filter-label">Status</InputLabel>
                        <Select
                            labelId="status-filter-label"
                            label="Status"
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                        >
                            <MenuItem value="">
                                <em>All</em>
                            </MenuItem>
                            {statuses.map((st) => (
                                <MenuItem key={st} value={st}>
                                    {st}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>

                    <TextField
                        size="small"
                        sx={{ minWidth: 260, flex: 1 }}
                        label={`Search ${props?.invoice === "invoice" ? "Invoices" : "Quotations"} (Company, Payment Mode, Status, Date)`}
                        variant="outlined"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </Box>
                <Paper elevation={3} sx={{ p: 2, borderRadius: '8px', width: '95%' }}>
                    <Tabs value={listTab} onChange={(e, v) => setListTab(v)} sx={{ mb: 1 }}>
                        <Tab label={`Active (${activeInvoices.length})`} />
                        <Tab label={`Cancelled (${cancelledInvoices.length})`} />
                    </Tabs>
                    <TableContainer>
                        <Table aria-label="collapsible table">
                            <TableHead>
                                <TableRow>
                                    <TableCell />
                                    {props?.invoice === "invoice" ? <TableCell>Invoice Number</TableCell> : null}
                                    <TableCell>Company</TableCell>
                                    <TableCell>Order Ref</TableCell>
                                    <TableCell>Payment Mode</TableCell>
                                    <TableCell>Delivery Address</TableCell>
                                    <TableCell align="right">Grand Total</TableCell>
                                    <TableCell>Status</TableCell>
                                    <TableCell>Invoice Date</TableCell>
                                    <TableCell>Assign To</TableCell>
                                    <TableCell>Actions</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {displayedInvoices?.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={9} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                                            {listTab === 1 ? "No cancelled invoices found." : "No active invoices found."}
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    displayedInvoices
                                        ?.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                                        .map((invoice) => (
                                            <InvoiceRow
                                                key={invoice._id}
                                                invoice={{ ...invoice, orderRef: typeof invoice.orderId === 'object' && invoice.orderId?.orderReferenceNo ? invoice.orderId.orderReferenceNo : null }}
                                                navigate={navigate}
                                                onInvoiceUpdate={handleInvoiceUpdate}
                                                invoiceType={props?.invoice}
                                                invoiceCount={invoiceCount}
                                                users={users}
                                            />
                                        ))
                                )}
                            </TableBody>
                        </Table>
                    </TableContainer>
                    {/* Pagination Component */}
                    {displayedInvoices?.length > 0 && (
                        <TablePagination
                            rowsPerPageOptions={[5, 10, 25, 50]}
                            component="div"
                            count={displayedInvoices.length}
                            rowsPerPage={rowsPerPage}
                            page={page}
                            onPageChange={handleChangePage}
                            onRowsPerPageChange={handleChangeRowsPerPage}
                        />
                    )}
                </Paper>
            </>
        </Box>
    );
};

export default SalesInvoiceList;