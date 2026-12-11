import React, { useState, useEffect, useMemo } from 'react';
import {
    Box,
    Typography,
    TextField,
    Button,
    Grid,
    Paper,
    MenuItem,
    FormControl,
    InputLabel,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    IconButton,
    CircularProgress,
    Autocomplete,
    Select,
    Chip,
} from '@mui/material';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import dayjs from 'dayjs';
import DeleteIcon from '@mui/icons-material/Delete';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import axios from 'axios';
import { useAuth } from '../../context/auth';
import { parseSendToEmails } from '../../utils/functions';
import { getProductGstAmount } from '../../utils/productPricing';

const formatShippingAddress = (shippingInfo) => {
    if (!shippingInfo) return '';
    const parts = [
        shippingInfo.address,
        shippingInfo.landmark,
        shippingInfo.city,
        shippingInfo.state,
        shippingInfo.country,
        shippingInfo.pincode != null ? String(shippingInfo.pincode) : '',
    ]
        .map((p) => String(p || '').trim())
        .filter(Boolean);
    return parts.join(', ');
};

const orderLabel = (order) => {
    if (!order) return '';
    const ref = order.orderReferenceNo || order._id;
    const buyer = order.buyer?.name || '';
    const amount = order.amount != null ? `₹${Number(order.amount).toLocaleString('en-IN')}` : '';
    const date = order.createdAt ? dayjs(order.createdAt).format('DD MMM YYYY') : '';
    return [ref, buyer, amount, date].filter(Boolean).join(' · ');
};

const mapOrderProductsToRows = (orderProducts = []) =>
    (Array.isArray(orderProducts) ? orderProducts : []).map((item, idx) => {
        const qty = Number(item.quantity) || 1;
        const rate = Number(item.price) || Number(item.discountPrice) || 0;
        const gstPercentage = Number(item.gstPercentage) || 0;
        const totalAmount =
            item.totalAmount != null ? Number(item.totalAmount) : rate * qty;
        return {
            id: `${item.productId || 'line'}-${idx}-${Date.now()}`,
            productId: item.productId,
            productName: item.name || 'Product',
            hsn: item.hsn || '',
            gstPercentage,
            quantity: qty,
            rate,
            totalAmount,
            sendInvoice: Boolean(item.sendInvoice),
        };
    });

const buildSendToOptions = (company, order) => {
    const options = [];
    const seen = new Set();

    const push = (email, name, source) => {
        const value = String(email || '').trim();
        if (!value) return;
        const key = value.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        options.push({
            email: value,
            name: name || value,
            source: source || '',
        });
    };

    (company?.contactPersons || []).forEach((person) => {
        push(person?.email, person?.name, person?.designation || 'Company contact');
    });

    if (order?.buyer?.email) {
        push(order.buyer.email, order.buyer.name || 'Buyer', 'Order buyer');
    }

    return options;
};

const buildDeliveryOptionsFromOrder = (order, company) => {
    const options = [];
    const shipping = formatShippingAddress(order?.shippingInfo);
    if (shipping) options.push(shipping);

    if (order?.shippingInfo?.address) {
        const short = `${order.shippingInfo.address}${
            order.shippingInfo.pincode != null ? ` - ${order.shippingInfo.pincode}` : ''
        }`;
        if (short && short !== shipping) options.push(short);
    }

    (company?.serviceDeliveryAddresses || []).forEach((row) => {
        if (row?.address) {
            options.push(`${row.address}${row.pincode ? ` - ${row.pincode}` : ''}`.trim());
        }
    });

    return [...new Set(options.filter(Boolean))];
};

const AddSalesInvoice = () => {
    const navigate = useNavigate();
    const { auth } = useAuth();
    const { invoiceId } = useParams();
    const [searchParams] = useSearchParams();
    const employeeName = searchParams.get('employeeName');
    const invoiceType = searchParams.get('invoiceType') || 'invoice';
    const orderIdFromParams = searchParams.get('orderId');

    const [invoicePreviewNumber, setInvoicePreviewNumber] = useState('');
    const [invoiceData, setInvoiceData] = useState({
        companyId: '',
        modeOfPayment: 'Cash',
        deliveryAddress: '',
        reference: '',
        description: '',
        sendTo: [],
        invoiceDate: dayjs(),
        orderId: orderIdFromParams && orderIdFromParams !== 'null' ? orderIdFromParams : '',
        assignedTo: employeeName && employeeName !== 'null' ? employeeName : '',
        assignedToName: '',
    });

    const [orders, setOrders] = useState([]);
    const [ordersLoading, setOrdersLoading] = useState(true);
    const [selectedOrder, setSelectedOrder] = useState(null);
    const [companyData, setCompanyData] = useState(null);
    const [productsInTable, setProductsInTable] = useState([]);
    const [loading, setLoading] = useState(false);
    const [orderLoading, setOrderLoading] = useState(false);

    const resolveAssignedFromOrder = (order) => {
        const emp = order?.employeeId;
        if (!emp) return { assignedTo: '', assignedToName: '' };
        const userId =
            emp.userId?._id ||
            emp.userId ||
            (typeof emp === 'object' && emp.userId ? emp.userId : '');
        const name = emp.name || '';
        return {
            assignedTo: userId ? String(userId) : '',
            assignedToName: name || '',
        };
    };

    useEffect(() => {
        if (!auth?.token) return;
        fetchSalesInvoiceCountPreview();
        fetchOrders();
    }, [auth?.token]);

    const generateInvoiceNumber = (count, format) => {
        if (!format || format.trim() === '') return count.toString();
        const lastNumberMatch = format.match(/(\d+)(?!.*\d)/);
        if (lastNumberMatch) {
            const numberDigits = lastNumberMatch[1].length;
            const prefix = format.substring(0, format.lastIndexOf(lastNumberMatch[1]));
            return prefix + count.toString().padStart(numberDigits, '0');
        }
        return format + count.toString().padStart(5, '0');
    };

    const fetchSalesInvoiceCountPreview = async () => {
        try {
            const { data } = await axios.get(`${import.meta.env.VITE_SERVER_URL}/api/v1/common-details`, {
                headers: { Authorization: auth.token },
            });
            if (data?.success) {
                const count = (data.commonDetails?.salesInvoiceCount || 0) + 1;
                const format = data.commonDetails?.globalInvoiceFormat || '';
                setInvoicePreviewNumber(generateInvoiceNumber(count, format));
            }
        } catch (error) {
            console.error(error);
        }
    };

    const fetchOrders = async () => {
        try {
            setOrdersLoading(true);
            const { data } = await axios.get(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/user/admin-orders?page=1&limit=1000`,
                { headers: { Authorization: auth.token } }
            );
            if (data?.success) {
                setOrders(Array.isArray(data.orders) ? data.orders : []);
            }
        } catch (error) {
            console.error(error);
            toast.error('Failed to load orders');
            setOrders([]);
        } finally {
            setOrdersLoading(false);
        }
    };

    const fetchOrderDetails = async (orderId) => {
        if (!orderId) return null;
        try {
            setOrderLoading(true);
            const { data } = await axios.get(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/user/order-detail`,
                {
                    params: { orderId },
                    headers: { Authorization: auth.token },
                }
            );
            const detail = Array.isArray(data?.orderDetails)
                ? data.orderDetails[0]
                : data?.orderDetails || data?.order || null;
            return detail;
        } catch (error) {
            console.error(error);
            // Fallback to list item
            return orders.find((o) => String(o._id) === String(orderId)) || null;
        } finally {
            setOrderLoading(false);
        }
    };

    const fetchCompanyData = async (companyId) => {
        if (!companyId) {
            setCompanyData(null);
            return null;
        }
        try {
            const { data } = await axios.get(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/company/get/${companyId}`,
                { headers: { Authorization: auth.token } }
            );
            if (data?.success && data.company) {
                setCompanyData(data.company);
                return data.company;
            }
        } catch (error) {
            console.error(error);
        }
        setCompanyData(null);
        return null;
    };

    const applyOrderToForm = async (order, { preserveSendTo = false, preserveDelivery = false } = {}) => {
        if (!order) {
            setSelectedOrder(null);
            setCompanyData(null);
            setProductsInTable([]);
            setInvoiceData((prev) => ({
                ...prev,
                orderId: '',
                companyId: '',
                deliveryAddress: '',
                sendTo: [],
                reference: '',
                assignedTo: '',
                assignedToName: '',
            }));
            return;
        }

        setSelectedOrder(order);
        const companyId = order.companyId?._id || order.companyId || '';
        let company =
            order.companyId && typeof order.companyId === 'object' && order.companyId.contactPersons
                ? order.companyId
                : null;
        if (company) {
            setCompanyData(company);
        } else if (companyId) {
            company = await fetchCompanyData(companyId);
        } else {
            setCompanyData(null);
        }
        const deliveryOptions = buildDeliveryOptionsFromOrder(order, company);
        const sendOptions = buildSendToOptions(company, order);
        const defaultDelivery = deliveryOptions[0] || formatShippingAddress(order.shippingInfo) || '';
        const defaultSendTo = sendOptions.length ? [sendOptions[0].email] : [];
        const assignment = resolveAssignedFromOrder(order);

        setProductsInTable(mapOrderProductsToRows(order.products));
        setInvoiceData((prev) => ({
            ...prev,
            orderId: order._id,
            companyId,
            deliveryAddress: preserveDelivery && prev.deliveryAddress
                ? prev.deliveryAddress
                : defaultDelivery,
            sendTo: preserveSendTo && prev.sendTo?.length ? prev.sendTo : defaultSendTo,
            reference: prev.reference || order.orderReferenceNo || '',
            assignedTo: assignment.assignedTo || prev.assignedTo || '',
            assignedToName: assignment.assignedToName || prev.assignedToName || '',
            modeOfPayment:
                prev.modeOfPayment ||
                (order.paymentMethod === 'online'
                    ? 'UPI'
                    : order.paymentMethod === 'credit'
                      ? 'OTHERS'
                      : 'Cash'),
        }));
    };

    // Prefill from query orderId
    useEffect(() => {
        if (!auth?.token || invoiceId || !orderIdFromParams || orderIdFromParams === 'null') return;
        if (!orders.length && ordersLoading) return;

        const bootstrap = async () => {
            const detail = await fetchOrderDetails(orderIdFromParams);
            if (detail) await applyOrderToForm(detail);
        };
        bootstrap();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [auth?.token, orderIdFromParams, ordersLoading, invoiceId]);

    // Edit existing invoice
    useEffect(() => {
        const fetchInvoiceDetails = async () => {
            if (!invoiceId || !auth?.token) return;
            try {
                setLoading(true);
                const { data } = await axios.get(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/get/${invoiceId}`,
                    { headers: { Authorization: auth.token } }
                );
                if (!data?.success) {
                    toast.error(data?.message || 'Failed to fetch invoice.');
                    return;
                }

                const invoice = data.salesInvoice;
                const orderId = invoice.orderId?._id || invoice.orderId || '';
                setInvoiceData({
                    companyId: invoice.companyId?._id || invoice.companyId || '',
                    modeOfPayment: invoice.modeOfPayment || 'Cash',
                    deliveryAddress:
                        typeof invoice.deliveryAddress === 'object' && invoice.deliveryAddress !== null
                            ? `${invoice.deliveryAddress.address} - ${invoice.deliveryAddress.pincode}`
                            : invoice.deliveryAddress || '',
                    reference: invoice.reference || '',
                    description: invoice.description || '',
                    sendTo: parseSendToEmails(invoice.sendTo),
                    invoiceDate: invoice.invoiceDate ? dayjs(invoice.invoiceDate) : dayjs(),
                    orderId,
                    assignedTo: invoice.assignedTo?._id || invoice.assignedTo || '',
                    assignedToName: invoice.assignedTo?.name || '',
                });

                setProductsInTable(
                    (invoice.products || []).map((p, idx) => ({
                        id: Date.now() + Math.random() + idx,
                        productId: p.productId?._id || p.productId,
                        productName: p.productName || p.productId?.name || '',
                        hsn: p.hsn || p.productId?.hsn || '',
                        gstPercentage: Number(p.gstPercentage) || 0,
                        quantity: p.quantity,
                        rate: p.rate,
                        totalAmount: p.totalAmount,
                    }))
                );

                if (orderId) {
                    const detail = await fetchOrderDetails(orderId);
                    if (detail) {
                        setSelectedOrder(detail);
                        const companyId = detail.companyId?._id || detail.companyId || invoice.companyId?._id;
                        if (companyId) await fetchCompanyData(companyId);
                    } else if (invoice.companyId?._id || invoice.companyId) {
                        await fetchCompanyData(invoice.companyId?._id || invoice.companyId);
                    }
                } else if (invoice.companyId?._id || invoice.companyId) {
                    await fetchCompanyData(invoice.companyId?._id || invoice.companyId);
                }
            } catch (error) {
                toast.error('Error fetching invoice details.');
            } finally {
                setLoading(false);
            }
        };
        fetchInvoiceDetails();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [invoiceId, auth?.token]);

    const handleOrderChange = async (_event, order) => {
        if (!order) {
            await applyOrderToForm(null);
            return;
        }
        const detail = await fetchOrderDetails(order._id);
        await applyOrderToForm(detail || order);
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setInvoiceData((prev) => ({ ...prev, [name]: value }));
    };

    const handleDeleteProduct = (idToDelete) => {
        setProductsInTable((prev) => prev.filter((p) => p.id !== idToDelete));
        toast.success('Product removed!');
    };

    const deliveryOptions = useMemo(
        () => buildDeliveryOptionsFromOrder(selectedOrder, companyData),
        [selectedOrder, companyData]
    );

    const sendToOptions = useMemo(
        () => buildSendToOptions(companyData, selectedOrder),
        [companyData, selectedOrder]
    );

    const totals = useMemo(() => {
        const subtotal = productsInTable.reduce((sum, item) => sum + Number(item.totalAmount || 0), 0);
        const tax = productsInTable.reduce(
            (sum, item) => sum + getProductGstAmount(item.totalAmount, item.gstPercentage),
            0
        );
        return { subtotal, tax, grandTotal: subtotal + tax };
    }, [productsInTable]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        const {
            companyId,
            modeOfPayment,
            deliveryAddress,
            reference,
            description,
            sendTo,
            invoiceDate,
            orderId,
            assignedTo,
        } = invoiceData;

        if (!orderId) {
            toast.error('Please select an order.');
            return;
        }
        if (!companyId) {
            toast.error('Selected order has no company. Link a company on the order first.');
            return;
        }
        if (!modeOfPayment || !deliveryAddress || productsInTable.length === 0) {
            toast.error('Please fill delivery address, payment mode, and keep at least one order product.');
            return;
        }
        if (!sendTo?.length) {
            toast.error('Please select at least one Send To contact from the order/company.');
            return;
        }

        const payload = {
            companyId,
            orderId,
            products: productsInTable.map((p) => ({
                productId: p.productId,
                productName: p.productName,
                quantity: p.quantity,
                rate: p.rate,
                totalAmount: p.totalAmount,
                hsn: p.hsn,
                gstPercentage: p.gstPercentage,
            })),
            modeOfPayment,
            deliveryAddress,
            reference,
            description,
            subtotal: totals.subtotal,
            tax: totals.tax,
            grandTotal: totals.grandTotal,
            sendTo,
            invoiceDate: invoiceDate ? invoiceDate.toISOString() : new Date().toISOString(),
            ...(assignedTo || employeeName
                ? { assignedTo: assignedTo || employeeName }
                : {}),
            invoiceType,
        };

        try {
            setLoading(true);
            let data;
            if (invoiceId) {
                const res = await axios.put(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/update/${invoiceId}`,
                    payload,
                    { headers: { Authorization: auth.token } }
                );
                data = res.data;
            } else {
                const res = await axios.post(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/create`,
                    payload,
                    { headers: { Authorization: auth.token } }
                );
                data = res.data;
            }

            if (data?.success) {
                toast.success(
                    invoiceType === 'quotation'
                        ? 'Sales quotation saved'
                        : 'Sales invoice saved'
                );
                handleCancel();
            } else {
                toast.error(data?.message || 'Failed to save.');
            }
        } catch (error) {
            toast.error(error.response?.data?.message || 'Something went wrong while saving.');
        } finally {
            setLoading(false);
        }
    };

    const handleCancel = () => {
        if (invoiceType === 'quotation') {
            navigate('../salesQuotationList');
        } else {
            navigate('../salesInvoiceList');
        }
    };

    const selectedOrderValue =
        orders.find((o) => String(o._id) === String(invoiceData.orderId)) ||
        selectedOrder ||
        null;

    if ((ordersLoading || loading) && !orders.length && !invoiceId) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }}>
                <CircularProgress />
            </Box>
        );
    }

    return (
        <Box sx={{ p: 3, bgcolor: 'background.default', minHeight: '100vh' }}>
            <Typography variant="h5" component="h1" gutterBottom sx={{ mb: 3, color: '#019ee3', fontWeight: 'bold' }}>
                {invoiceId ? 'Edit' : 'Add'} Sales {invoiceType === 'quotation' ? 'Quotation' : 'Invoice'}
            </Typography>
            {invoiceType !== 'quotation' && invoicePreviewNumber ? (
                <Typography variant="body2" sx={{ mb: 2, color: 'text.secondary' }}>
                    Next invoice number (preview): {invoicePreviewNumber}
                </Typography>
            ) : null}

            <Paper elevation={3} sx={{ p: 4, mb: 4, borderRadius: '8px' }}>
                <Grid container spacing={3}>
                    <Grid item xs={12}>
                        <Autocomplete
                            options={orders}
                            loading={ordersLoading || orderLoading}
                            getOptionLabel={(option) => orderLabel(option)}
                            isOptionEqualToValue={(option, value) =>
                                String(option?._id) === String(value?._id)
                            }
                            value={selectedOrderValue}
                            onChange={handleOrderChange}
                            disabled={Boolean(invoiceId)}
                            renderInput={(params) => (
                                <TextField
                                    {...params}
                                    label="Order *"
                                    size="small"
                                    margin="normal"
                                    required
                                    helperText="Products, delivery address and Send To are taken from the selected order"
                                    InputProps={{
                                        ...params.InputProps,
                                        endAdornment: (
                                            <>
                                                {ordersLoading || orderLoading ? (
                                                    <CircularProgress color="inherit" size={18} />
                                                ) : null}
                                                {params.InputProps.endAdornment}
                                            </>
                                        ),
                                    }}
                                />
                            )}
                        />
                    </Grid>

                    {selectedOrder ? (
                        <Grid item xs={12}>
                            <Box className="rounded-xl border border-[#cfeef8] bg-[#f7fafd] p-3 flex flex-wrap gap-2 items-center">
                                <Chip
                                    size="small"
                                    color="primary"
                                    label={`Ref: ${selectedOrder.orderReferenceNo || selectedOrder._id}`}
                                />
                                {selectedOrder.buyer?.name ? (
                                    <Chip size="small" label={`Buyer: ${selectedOrder.buyer.name}`} />
                                ) : null}
                                {companyData?.companyName ? (
                                    <Chip size="small" label={`Company: ${companyData.companyName}`} />
                                ) : (
                                    <Chip size="small" color="warning" label="No company on order" />
                                )}
                                <Chip
                                    size="small"
                                    label={`Products: ${(selectedOrder.products || []).length}`}
                                />
                                {invoiceData.assignedToName || selectedOrder.employeeId?.name ? (
                                    <Chip
                                        size="small"
                                        color="success"
                                        label={`Assign To: ${
                                            invoiceData.assignedToName ||
                                            selectedOrder.employeeId?.name
                                        }`}
                                    />
                                ) : (
                                    <Chip
                                        size="small"
                                        color="warning"
                                        label="Assign To: not assigned on order"
                                    />
                                )}
                            </Box>
                        </Grid>
                    ) : null}

                    <Grid item xs={12} sm={6}>
                        <TextField
                            fullWidth
                            margin="normal"
                            label="Assign To"
                            size="small"
                            value={
                                invoiceData.assignedToName ||
                                selectedOrder?.employeeId?.name ||
                                (invoiceData.assignedTo ? 'Assigned from order' : 'Not assigned on order')
                            }
                            InputProps={{ readOnly: true }}
                            helperText="Taken from the employee already assigned on the selected order"
                        />
                    </Grid>

                    <Grid item xs={12} sm={6}>
                        <FormControl fullWidth margin="normal" size="small" required>
                            <InputLabel id="mode-of-payment-label">Mode Of Payment</InputLabel>
                            <Select
                                labelId="mode-of-payment-label"
                                name="modeOfPayment"
                                value={invoiceData.modeOfPayment}
                                onChange={handleChange}
                                label="Mode Of Payment"
                            >
                                <MenuItem value="Cash">Cash</MenuItem>
                                <MenuItem value="Card">Card</MenuItem>
                                <MenuItem value="Bank Transfer">Bank Transfer</MenuItem>
                                <MenuItem value="UPI">UPI</MenuItem>
                                <MenuItem value="Cheque">Cheque</MenuItem>
                                <MenuItem value="OTHERS">OTHERS</MenuItem>
                            </Select>
                        </FormControl>
                    </Grid>

                    <Grid item xs={12} sm={6}>
                        <FormControl fullWidth margin="normal" size="small" required disabled={!invoiceData.orderId}>
                            <InputLabel id="delivery-address-label">Delivery Address (from order)</InputLabel>
                            <Select
                                labelId="delivery-address-label"
                                name="deliveryAddress"
                                value={invoiceData.deliveryAddress}
                                onChange={handleChange}
                                label="Delivery Address (from order)"
                            >
                                <MenuItem value="">
                                    <em>Select delivery address</em>
                                </MenuItem>
                                {deliveryOptions.map((addr) => (
                                    <MenuItem key={addr} value={addr}>
                                        {addr}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                    </Grid>

                    <Grid item xs={12} sm={6}>
                        <TextField
                            fullWidth
                            margin="normal"
                            label="Reference"
                            name="reference"
                            value={invoiceData.reference}
                            onChange={handleChange}
                            size="small"
                        />
                    </Grid>

                    <Grid item xs={12} sm={6}>
                        <LocalizationProvider dateAdapter={AdapterDayjs}>
                            <DatePicker
                                label={invoiceType === 'quotation' ? 'Quotation Date' : 'Invoice Date'}
                                value={invoiceData.invoiceDate}
                                onChange={(newValue) =>
                                    setInvoiceData((prev) => ({ ...prev, invoiceDate: newValue }))
                                }
                                slotProps={{ textField: { fullWidth: true, margin: 'normal', size: 'small' } }}
                            />
                        </LocalizationProvider>
                    </Grid>

                    <Grid item xs={12} sm={6}>
                        <FormControl
                            fullWidth
                            margin="normal"
                            size="small"
                            required
                            disabled={!invoiceData.orderId || !sendToOptions.length}
                        >
                            <InputLabel id="send-to-label">Send To (from order)</InputLabel>
                            <Select
                                labelId="send-to-label"
                                name="sendTo"
                                multiple
                                value={invoiceData.sendTo}
                                onChange={handleChange}
                                label="Send To (from order)"
                                renderValue={(selected) =>
                                    selected
                                        .map((email) => {
                                            const person = sendToOptions.find((p) => p.email === email);
                                            return person ? person.name : email;
                                        })
                                        .join(', ')
                                }
                            >
                                {sendToOptions.map((person) => (
                                    <MenuItem key={person.email} value={person.email}>
                                        {person.name} ({person.email})
                                        {person.source ? ` · ${person.source}` : ''}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                        {invoiceData.orderId && !sendToOptions.length ? (
                            <Typography variant="caption" color="error">
                                No emails found on this order&apos;s company contacts or buyer.
                            </Typography>
                        ) : null}
                    </Grid>

                    <Grid item xs={12}>
                        <TextField
                            fullWidth
                            margin="normal"
                            label="Description"
                            name="description"
                            value={invoiceData.description}
                            onChange={handleChange}
                            multiline
                            rows={2}
                            size="small"
                        />
                    </Grid>
                </Grid>

                <Box sx={{ mt: 3, display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                    <Button
                        variant="contained"
                        onClick={handleSubmit}
                        disabled={loading || !invoiceData.orderId}
                        sx={{ bgcolor: '#019ee3', '&:hover': { bgcolor: '#017bb3' } }}
                    >
                        {loading ? 'Saving…' : 'Submit'}
                    </Button>
                    <Button variant="outlined" color="error" onClick={handleCancel} disabled={loading}>
                        Cancel
                    </Button>
                </Box>
            </Paper>

            <Typography variant="h6" sx={{ mb: 1, color: '#019ee3' }}>
                Products from order
            </Typography>
            <TableContainer component={Paper} elevation={3}>
                <Table>
                    <TableHead>
                        <TableRow sx={{ bgcolor: '#f0f0f0' }}>
                            <TableCell>S.No</TableCell>
                            <TableCell>Product</TableCell>
                            <TableCell>HSN</TableCell>
                            <TableCell align="right">Qty</TableCell>
                            <TableCell align="right">Rate</TableCell>
                            <TableCell align="right">GST %</TableCell>
                            <TableCell align="right">Line Total</TableCell>
                            <TableCell align="center">Action</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {!invoiceData.orderId ? (
                            <TableRow>
                                <TableCell colSpan={8} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                                    Select an order to load its products.
                                </TableCell>
                            </TableRow>
                        ) : productsInTable.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={8} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                                    This order has no products.
                                </TableCell>
                            </TableRow>
                        ) : (
                            productsInTable.map((product, index) => (
                                <TableRow key={product.id}>
                                    <TableCell>{index + 1}</TableCell>
                                    <TableCell>{product.productName}</TableCell>
                                    <TableCell>{product.hsn || '—'}</TableCell>
                                    <TableCell align="right">{product.quantity}</TableCell>
                                    <TableCell align="right">{product.rate}</TableCell>
                                    <TableCell align="right">{product.gstPercentage}</TableCell>
                                    <TableCell align="right">{product.totalAmount}</TableCell>
                                    <TableCell align="center">
                                        <IconButton size="small" onClick={() => handleDeleteProduct(product.id)}>
                                            <DeleteIcon fontSize="small" color="error" />
                                        </IconButton>
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </TableContainer>

            <Box sx={{ mt: 2, textAlign: 'right' }}>
                <Typography variant="body2">Subtotal: ₹{totals.subtotal.toFixed(2)}</Typography>
                <Typography variant="body2">Tax (GST): ₹{totals.tax.toFixed(2)}</Typography>
                <Typography variant="subtitle1" fontWeight="bold">
                    Grand Total: ₹{totals.grandTotal.toFixed(2)}
                </Typography>
            </Box>
        </Box>
    );
};

export default AddSalesInvoice;
