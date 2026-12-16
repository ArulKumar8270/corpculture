import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useAuth } from '../../context/auth';
import {
    Typography, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
    CircularProgress, Box, Button, TextField, TablePagination, Dialog, DialogTitle,
    DialogContent, DialogActions, Select, MenuItem, FormControl, InputLabel, Grid,
    Chip
} from '@mui/material';
import toast from 'react-hot-toast';
import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import TrashStatusToggle from '../../components/TrashStatusToggle';
import TrashActions from '../../components/TrashActions';
import { buildTrashListUrl, restoreFromTrash, isTrashView } from '../../utils/trashApi';

const normalizePhone = (value) => String(value || '').replace(/\D/g, '');
const employeeKey = (emp) => {
    const mobile = normalizePhone(emp?.mobile);
    const email = String(emp?.email || '').trim().toLowerCase();
    return mobile || email || String(emp?.name || '').trim().toLowerCase();
};

const buildEmployeeList = (company, savedEmployees = []) => {
    const contacts = Array.isArray(company?.contactPersons) ? company.contactPersons : [];
    const saved = Array.isArray(savedEmployees) ? savedEmployees : [];

    const fromCompany = contacts.map((person) => {
        const key = employeeKey(person);
        const matched = saved.find((emp) => employeeKey(emp) === key);
        return {
            name: person?.name || '',
            mobile: person?.mobile || '',
            email: person?.email || '',
            designation: person?.designation || '',
            status: matched?.status || 'Pending',
        };
    });

    // Keep any saved employees no longer on the company contact list
    saved.forEach((emp) => {
        const key = employeeKey(emp);
        if (!key) return;
        if (!fromCompany.some((row) => employeeKey(row) === key)) {
            fromCompany.push({
                name: emp?.name || '',
                mobile: emp?.mobile || '',
                email: emp?.email || '',
                designation: emp?.designation || '',
                status: emp?.status || 'Pending',
            });
        }
    });

    return fromCompany;
};

const CreditManagement = () => {
    const { auth } = useAuth();
    const [credits, setCredits] = useState([]);
    const [companies, setCompanies] = useState([]);
    const [companiesLoading, setCompaniesLoading] = useState(true);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [totalCount, setTotalCount] = useState(0);
    
    // Filter states
    const [selectedCompanyId, setSelectedCompanyId] = useState('');
    const [creditTypeFilter, setCreditTypeFilter] = useState('');
    const [creditCategoryFilter, setCreditCategoryFilter] = useState('');
    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');
    const [appliedFilters, setAppliedFilters] = useState({
        companyId: '',
        creditType: '',
        creditCategory: '',
        fromDate: '',
        toDate: ''
    });

    // Modal states
    const [modalOpen, setModalOpen] = useState(false);
    const [editingCredit, setEditingCredit] = useState(null);
    const [formData, setFormData] = useState({
        companyId: '',
        amount: '',
        description: '',
        creditType: 'Given',
        creditCategory: 'Sales',
        unlimitedCredit: false,
    });
    const [allowedEmployees, setAllowedEmployees] = useState([]);
    const [formLoading, setFormLoading] = useState(false);
    const [viewMode, setViewMode] = useState('active');
    const [smsCredits, setSmsCredits] = useState(null);
    const [smsCreditsLoading, setSmsCreditsLoading] = useState(false);

    // Fetch companies for dropdown
    useEffect(() => {
        const fetchCompanies = async () => {
            try {
                setCompaniesLoading(true);
                const { data } = await axios.get(`${import.meta.env.VITE_SERVER_URL}/api/v1/company/all?limit=1000`, {
                    headers: { Authorization: auth.token }
                });
                if (data?.success) {
                    setCompanies(data.companies || []);
                }
            } catch (err) {
                console.error('Error fetching companies:', err);
                toast.error('Failed to fetch companies');
            } finally {
                setCompaniesLoading(false);
            }
        };

        if (auth?.token) {
            fetchCompanies();
        }
    }, [auth?.token]);

    useEffect(() => {
        const fetchSmsCredits = async () => {
            if (!auth?.token) return;
            try {
                setSmsCreditsLoading(true);
                const { data } = await axios.get(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/credit/sms-credits`,
                    { headers: { Authorization: auth.token } }
                );
                if (data?.success) {
                    setSmsCredits(data);
                }
            } catch (err) {
                console.error('Error fetching SMS credits:', err);
            } finally {
                setSmsCreditsLoading(false);
            }
        };
        fetchSmsCredits();
    }, [auth?.token]);

    // Refresh employee list once companies are available in the open modal
    useEffect(() => {
        if (!modalOpen || !formData.companyId || formData.creditType !== 'Given') return;
        if (!companies.length) return;
        syncEmployeesForCompany(
            formData.companyId,
            editingCredit?.allowedEmployees || allowedEmployees,
            formData.creditType
        );
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [companies, modalOpen]);

    // Fetch credits
    useEffect(() => {
        const fetchCredits = async () => {
            try {
                setLoading(true);
                const queryParams = new URLSearchParams({
                    page: page + 1,
                    limit: rowsPerPage,
                    companyId: appliedFilters.companyId || '',
                    creditType: appliedFilters.creditType || '',
                    creditCategory: appliedFilters.creditCategory || '',
                    fromDate: appliedFilters.fromDate || '',
                    toDate: appliedFilters.toDate || '',
                }).toString();

                const listUrl = buildTrashListUrl(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/credit/all?${queryParams}`,
                    viewMode
                );
                const { data } = await axios.get(listUrl, {
                    headers: { Authorization: auth.token }
                });

                if (data?.success) {
                    setCredits(data.credits || []);
                    setTotalCount(data.totalCount || 0);
                } else {
                    setError(data?.message || 'Failed to fetch credits.');
                    toast.error(data?.message || 'Failed to fetch credits.');
                }
            } catch (err) {
                console.error('Error fetching credits:', err);
                setError('Something went wrong while fetching credits.');
                toast.error('Something went wrong while fetching credits.');
            } finally {
                setLoading(false);
            }
        };

        if (auth?.token) {
            fetchCredits();
        }
    }, [auth?.token, page, rowsPerPage, appliedFilters, viewMode]);

    const handleChangePage = (event, newPage) => {
        setPage(newPage);
    };

    const handleChangeRowsPerPage = (event) => {
        setRowsPerPage(parseInt(event.target.value, 10));
        setPage(0);
    };

    const handleApplyFilters = () => {
        setAppliedFilters({
            companyId: selectedCompanyId,
            creditType: creditTypeFilter,
            creditCategory: creditCategoryFilter,
            fromDate: fromDate,
            toDate: toDate
        });
        setPage(0);
    };

    const handleClearFilters = () => {
        setSelectedCompanyId('');
        setCreditTypeFilter('');
        setCreditCategoryFilter('');
        setFromDate('');
        setToDate('');
        setAppliedFilters({
            companyId: '',
            creditType: '',
            creditCategory: '',
            fromDate: '',
            toDate: ''
        });
        setPage(0);
    };

    const syncEmployeesForCompany = (companyId, savedEmployees = [], creditType = 'Given') => {
        if (!companyId || creditType !== 'Given') {
            setAllowedEmployees([]);
            return;
        }
        const company = companies.find((c) => String(c._id) === String(companyId));
        setAllowedEmployees(buildEmployeeList(company, savedEmployees));
    };

    const loadCompanyUnlimited = async (companyId, category = 'Sales') => {
        if (!companyId) return false;
        try {
            const { data } = await axios.get(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/credit/company/${companyId}?page=1&limit=1000`,
                { headers: { Authorization: auth.token } }
            );
            return (data?.credits || []).some((row) => {
                if (row?.creditType !== 'Given' || !row?.unlimitedCredit) return false;
                return (row.creditCategory || 'Sales') === (category || 'Sales');
            });
        } catch (err) {
            console.error('Error loading company unlimited credit:', err);
            return false;
        }
    };

    const handleOpenModal = async (credit = null) => {
        if (credit) {
            const companyId = credit.companyId._id || credit.companyId;
            const creditType = credit.creditType || 'Given';
            const creditCategory = credit.creditCategory || 'Sales';
            const companyUnlimited = await loadCompanyUnlimited(companyId, creditCategory);
            setEditingCredit(credit);
            setFormData({
                companyId,
                amount: credit.amount.toString(),
                description: credit.description || '',
                creditType,
                creditCategory,
                unlimitedCredit:
                    companyUnlimited ||
                    (Boolean(credit.unlimitedCredit) && creditType === 'Given'),
            });
            syncEmployeesForCompany(companyId, credit.allowedEmployees || [], creditType);
        } else {
            setEditingCredit(null);
            setFormData({
                companyId: '',
                amount: '',
                description: '',
                creditType: 'Given',
                creditCategory: 'Sales',
                unlimitedCredit: false,
            });
            setAllowedEmployees([]);
        }
        setModalOpen(true);
    };

    const handleCloseModal = () => {
        setModalOpen(false);
        setEditingCredit(null);
        setFormData({
            companyId: '',
            amount: '',
            description: '',
            creditType: 'Given',
            creditCategory: 'Sales',
            unlimitedCredit: false,
        });
        setAllowedEmployees([]);
    };

    const handleFormChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => {
            const next = { ...prev, [name]: value };
            if (name === 'companyId') {
                syncEmployeesForCompany(value, [], next.creditType);
            }
            if (name === 'creditType') {
                syncEmployeesForCompany(
                    next.companyId,
                    editingCredit?.allowedEmployees || [],
                    value
                );
            }
            return next;
        });
    };

    const handleEmployeeStatus = (index, status) => {
        setAllowedEmployees((prev) =>
            prev.map((emp, i) => (i === index ? { ...emp, status } : emp))
        );
    };

    const handleApproveAllEmployees = () => {
        setAllowedEmployees((prev) =>
            prev.map((emp) => ({ ...emp, status: 'Approved' }))
        );
    };

    const handleRejectAllEmployees = () => {
        setAllowedEmployees((prev) =>
            prev.map((emp) => ({ ...emp, status: 'Rejected' }))
        );
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        
        const isUnlimited = Boolean(formData.unlimitedCredit);
        const unlimitedSkipsAmount = isUnlimited && formData.creditType === 'Given' && !editingCredit;
        if (!formData.companyId || (!unlimitedSkipsAmount && !formData.amount && formData.amount !== 0 && formData.amount !== '0')) {
            toast.error('Please select a company and enter an amount');
            return;
        }

        if (!unlimitedSkipsAmount && (isNaN(formData.amount) || parseFloat(formData.amount) < 0)) {
            toast.error('Amount must be a positive number');
            return;
        }

        setFormLoading(true);
        try {
            const payload = {
                companyId: formData.companyId,
                amount: unlimitedSkipsAmount && !formData.amount ? 0 : parseFloat(formData.amount || 0),
                unlimitedCredit: isUnlimited,
                description: formData.description,
                creditType: formData.creditType,
                creditCategory: formData.creditCategory || 'Sales',
                allowedEmployees:
                    formData.creditType === 'Given' ? allowedEmployees : [],
            };

            if (editingCredit) {
                // Update credit
                await axios.put(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/credit/update/${editingCredit._id}`,
                    payload,
                    { headers: { Authorization: auth.token } }
                );
                toast.success('Credit updated successfully!');
            } else {
                // Create credit
                await axios.post(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/credit/create`,
                    payload,
                    { headers: { Authorization: auth.token } }
                );
                toast.success('Credit added successfully!');
            }
            handleCloseModal();
            // Refresh credits list
            const queryParams = new URLSearchParams({
                page: page + 1,
                limit: rowsPerPage,
                companyId: appliedFilters.companyId || '',
                creditType: appliedFilters.creditType || '',
                creditCategory: appliedFilters.creditCategory || '',
                fromDate: appliedFilters.fromDate || '',
                toDate: appliedFilters.toDate || '',
            }).toString();
            const listUrl = buildTrashListUrl(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/credit/all?${queryParams}`,
                viewMode
            );
            const { data } = await axios.get(listUrl, {
                headers: { Authorization: auth.token }
            });
            if (data?.success) {
                setCredits(data.credits || []);
                setTotalCount(data.totalCount || 0);
            }
        } catch (err) {
            console.error('Error saving credit:', err);
            toast.error(err.response?.data?.message || (editingCredit ? 'Failed to update credit' : 'Failed to add credit'));
        } finally {
            setFormLoading(false);
        }
    };

    const handleDelete = async (creditId) => {
        if (!window.confirm('Are you sure you want to move this credit entry to trash?')) {
            return;
        }

        try {
            await axios.delete(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/credit/delete/${creditId}`,
                { headers: { Authorization: auth.token } }
            );
            toast.success('Credit moved to trash successfully!');
            // Refresh credits list
            const queryParams = new URLSearchParams({
                page: page + 1,
                limit: rowsPerPage,
                companyId: appliedFilters.companyId || '',
                creditType: appliedFilters.creditType || '',
                creditCategory: appliedFilters.creditCategory || '',
                fromDate: appliedFilters.fromDate || '',
                toDate: appliedFilters.toDate || '',
            }).toString();
            const listUrl = buildTrashListUrl(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/credit/all?${queryParams}`,
                viewMode
            );
            const { data } = await axios.get(listUrl, {
                headers: { Authorization: auth.token }
            });
            if (data?.success) {
                setCredits(data.credits || []);
                setTotalCount(data.totalCount || 0);
            }
        } catch (err) {
            console.error('Error moving to trash credit:', err);
            toast.error(err.response?.data?.message || 'Failed to move to trash credit');
        }
    };

    const handleRestore = async (creditId) => {
        if (!window.confirm('Restore this credit entry from trash?')) {
            return;
        }

        try {
            const { data } = await restoreFromTrash(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/credit`,
                creditId
            );
            if (data?.success) {
                toast.success(data.message || 'Credit restored successfully!');
                const queryParams = new URLSearchParams({
                    page: page + 1,
                    limit: rowsPerPage,
                    companyId: appliedFilters.companyId || '',
                    creditType: appliedFilters.creditType || '',
                    creditCategory: appliedFilters.creditCategory || '',
                    fromDate: appliedFilters.fromDate || '',
                    toDate: appliedFilters.toDate || '',
                }).toString();
                const listUrl = buildTrashListUrl(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/credit/all?${queryParams}`,
                    viewMode
                );
                const refresh = await axios.get(listUrl, {
                    headers: { Authorization: auth.token }
                });
                if (refresh.data?.success) {
                    setCredits(refresh.data.credits || []);
                    setTotalCount(refresh.data.totalCount || 0);
                }
            } else {
                toast.error(data?.message || 'Failed to restore credit');
            }
        } catch (err) {
            console.error('Error restoring credit:', err);
            toast.error(err.response?.data?.message || 'Failed to restore credit');
        }
    };

    if (loading && credits.length === 0) {
        return (
            <Box display="flex" justifyContent="center" alignItems="center" minHeight="200px">
                <CircularProgress />
            </Box>
        );
    }

    if (error && credits.length === 0) {
        return (
            <Box display="flex" justifyContent="center" alignItems="center" minHeight="200px">
                <Typography color="error">{error}</Typography>
            </Box>
        );
    }

    return (
        <div className="p-6 bg-gradient-to-br from-[#e6fbff] to-[#f7fafd] min-h-screen w-[98%]">
            <div className="flex justify-between items-center mb-6 gap-3 flex-wrap">
                <div>
                    <h1 className="text-2xl font-bold text-[#019ee3]">Credit Management</h1>
                    {/* <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                        Remaining SMS credits:{' '}
                        {smsCreditsLoading
                            ? 'Loading...'
                            : smsCredits?.credits != null
                              ? `${Number(smsCredits.credits).toLocaleString('en-IN')}${
                                    smsCredits.routeName ? ` (${smsCredits.routeName})` : ''
                                }`
                              : 'Unavailable'}
                    </Typography> */}
                </div>
                <Button
                    variant="contained"
                    color="primary"
                    startIcon={<AddIcon />}
                    onClick={() => handleOpenModal()}
                    className="bg-[#019ee3] hover:bg-[#017bb3] text-white px-4 py-2 rounded"
                    sx={{ display: isTrashView(viewMode) ? 'none' : undefined }}
                >
                    Add Credit
                </Button>
            </div>

            <TrashStatusToggle viewMode={viewMode} onChange={setViewMode} />

            {/* Filter Section */}
            <Paper className="p-4 mb-4 shadow-md rounded-xl bg-white">
                <Typography variant="h6" className="mb-3 text-[#019ee3] font-semibold">
                    Filters
                </Typography>
                <Grid container spacing={2} alignItems="center">
                    <Grid item xs={12} sm={6} md={3}>
                        <FormControl fullWidth size="small">
                            <InputLabel>Company</InputLabel>
                            <Select
                                value={selectedCompanyId}
                                onChange={(e) => setSelectedCompanyId(e.target.value)}
                                label="Company"
                                disabled={companiesLoading}
                                endAdornment={companiesLoading ? (
                                    <Box sx={{ display: 'flex', alignItems: 'center', pr: 2 }}>
                                        <CircularProgress size={20} />
                                    </Box>
                                ) : null}
                            >
                                {companiesLoading ? (
                                    <MenuItem disabled>
                                        <CircularProgress size={20} sx={{ mr: 1 }} />
                                        Loading companies...
                                    </MenuItem>
                                ) : (
                                    <>
                                        <MenuItem value="">All Companies</MenuItem>
                                        {companies.map((company) => (
                                            <MenuItem key={company._id} value={company._id}>
                                                {company.companyName}
                                            </MenuItem>
                                        ))}
                                    </>
                                )}
                            </Select>
                        </FormControl>
                    </Grid>
                    <Grid item xs={12} sm={6} md={2}>
                        <FormControl fullWidth size="small">
                            <InputLabel>Credit Type</InputLabel>
                            <Select
                                value={creditTypeFilter}
                                onChange={(e) => setCreditTypeFilter(e.target.value)}
                                label="Credit Type"
                            >
                                <MenuItem value="">All Types</MenuItem>
                                <MenuItem value="Given">Given</MenuItem>
                                <MenuItem value="Used">Used</MenuItem>
                                <MenuItem value="Adjusted">Adjusted</MenuItem>
                            </Select>
                        </FormControl>
                    </Grid>
                    <Grid item xs={12} sm={6} md={2}>
                        <FormControl fullWidth size="small">
                            <InputLabel>Category</InputLabel>
                            <Select
                                value={creditCategoryFilter}
                                onChange={(e) => setCreditCategoryFilter(e.target.value)}
                                label="Category"
                            >
                                <MenuItem value="">All Categories</MenuItem>
                                <MenuItem value="Sales">Sales</MenuItem>
                                <MenuItem value="Service">Service</MenuItem>
                                <MenuItem value="Rental">Rental</MenuItem>
                            </Select>
                        </FormControl>
                    </Grid>
                    <Grid item xs={12} sm={6} md={2}>
                        <TextField
                            fullWidth
                            label="From Date"
                            type="date"
                            size="small"
                            value={fromDate}
                            onChange={(e) => setFromDate(e.target.value)}
                            InputLabelProps={{ shrink: true }}
                        />
                    </Grid>
                    <Grid item xs={12} sm={6} md={2}>
                        <TextField
                            fullWidth
                            label="To Date"
                            type="date"
                            size="small"
                            value={toDate}
                            onChange={(e) => setToDate(e.target.value)}
                            InputLabelProps={{ shrink: true }}
                        />
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                        <div className="flex gap-2">
                            <Button
                                variant="contained"
                                color="primary"
                                onClick={handleApplyFilters}
                                className="bg-[#019ee3] hover:bg-[#017bb3] text-white px-4 py-2 rounded"
                            >
                                Apply Filter
                            </Button>
                            <Button
                                variant="outlined"
                                color="secondary"
                                onClick={handleClearFilters}
                                className="px-4 py-2 rounded"
                            >
                                Clear
                            </Button>
                        </div>
                    </Grid>
                </Grid>
            </Paper>

            {/* Credits Table */}
            <Paper className="p-4 shadow-md rounded-xl">
                {credits.length === 0 && !loading ? (
                    <Typography variant="body1" className="text-center text-gray-500 py-4">
                        No credits found.
                    </Typography>
                ) : (
                    <>
                        <TableContainer>
                            <Table>
                                <TableHead>
                                    <TableRow className="bg-gradient-to-r from-[#019ee3] to-[#afcb09] text-white">
                                        <TableCell sx={{ color: 'white' }}>Date</TableCell>
                                        <TableCell sx={{ color: 'white' }}>Company</TableCell>
                                        <TableCell sx={{ color: 'white' }}>Amount</TableCell>
                                        <TableCell sx={{ color: 'white' }}>Type</TableCell>
                                        <TableCell sx={{ color: 'white' }}>Category</TableCell>
                                        <TableCell sx={{ color: 'white' }}>Approved Employees</TableCell>
                                        <TableCell sx={{ color: 'white' }}>Description</TableCell>
                                        <TableCell sx={{ color: 'white' }}>Created By</TableCell>
                                        {isTrashView(viewMode) ? <TableCell sx={{ color: 'white' }}>Record Status</TableCell> : null}
                                        <TableCell sx={{ color: 'white' }}>Actions</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {credits.map((credit) => (
                                        <TableRow key={credit._id} className="hover:bg-gray-50">
                                            <TableCell>
                                                {new Date(credit.createdAt).toLocaleDateString()}
                                            </TableCell>
                                            <TableCell>
                                                {credit.companyId?.companyName || 'N/A'}
                                            </TableCell>
                                            <TableCell>
                                                {credit.unlimitedCredit && credit.creditType === 'Given' ? (
                                                    <Chip label="Unlimited" size="small" color="success" />
                                                ) : (
                                                    `₹ ${Number(credit.amount || 0).toLocaleString('en-IN')}`
                                                )}
                                            </TableCell>
                                            <TableCell>
                                                <Chip
                                                    label={credit.creditType}
                                                    size="small"
                                                    color={
                                                        credit.creditType === 'Given' ? 'success' :
                                                        credit.creditType === 'Used' ? 'error' :
                                                        'warning'
                                                    }
                                                    variant="outlined"
                                                />
                                            </TableCell>
                                            <TableCell>
                                                <Chip
                                                    label={credit.creditCategory || 'Sales'}
                                                    size="small"
                                                    color={
                                                        (credit.creditCategory || 'Sales') === 'Sales'
                                                            ? 'primary'
                                                            : (credit.creditCategory || 'Sales') === 'Service'
                                                              ? 'secondary'
                                                              : 'default'
                                                    }
                                                    variant="outlined"
                                                />
                                            </TableCell>
                                            <TableCell>
                                                {credit.creditType === 'Given' ? (
                                                    (() => {
                                                        const approved = (credit.allowedEmployees || []).filter(
                                                            (emp) => emp.status === 'Approved'
                                                        );
                                                        if (!(credit.allowedEmployees || []).length) {
                                                            return (
                                                                <Typography variant="body2" color="text.secondary">
                                                                    All company employees
                                                                </Typography>
                                                            );
                                                        }
                                                        if (!approved.length) {
                                                            return (
                                                                <Typography variant="body2" color="error">
                                                                    None approved
                                                                </Typography>
                                                            );
                                                        }
                                                        return (
                                                            <Box display="flex" flexWrap="wrap" gap={0.5}>
                                                                {approved.slice(0, 3).map((emp, idx) => (
                                                                    <Chip
                                                                        key={`${emp.mobile || emp.email}-${idx}`}
                                                                        label={emp.name || emp.mobile || emp.email}
                                                                        size="small"
                                                                        color="success"
                                                                        variant="outlined"
                                                                    />
                                                                ))}
                                                                {approved.length > 3 && (
                                                                    <Chip
                                                                        label={`+${approved.length - 3}`}
                                                                        size="small"
                                                                    />
                                                                )}
                                                            </Box>
                                                        );
                                                    })()
                                                ) : (
                                                    '—'
                                                )}
                                            </TableCell>
                                            <TableCell>{credit.description || 'N/A'}</TableCell>
                                            <TableCell>
                                                {credit.createdBy?.name || 'N/A'}
                                            </TableCell>
                                            {isTrashView(viewMode) ? (
                                                <TableCell>
                                                    <Chip label="Trash" size="small" color="warning" />
                                                </TableCell>
                                            ) : null}
                                            <TableCell>
                                                <TrashActions
                                                    viewMode={viewMode}
                                                    onEdit={() => handleOpenModal(credit)}
                                                    onTrash={() => handleDelete(credit._id)}
                                                    onRestore={() => handleRestore(credit._id)}
                                                />
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                        <TablePagination
                            rowsPerPageOptions={[5, 10, 25, 50]}
                            component="div"
                            count={totalCount}
                            rowsPerPage={rowsPerPage}
                            page={page}
                            onPageChange={handleChangePage}
                            onRowsPerPageChange={handleChangeRowsPerPage}
                        />
                    </>
                )}
            </Paper>

            {/* Add/Edit Credit Modal */}
            <Dialog open={modalOpen} onClose={handleCloseModal} maxWidth="md" fullWidth>
                <DialogTitle>
                    {editingCredit ? 'Edit Credit' : 'Add New Credit'}
                </DialogTitle>
                <form onSubmit={handleSubmit}>
                    <DialogContent>
                        <div className="flex flex-col gap-4 mt-2">
                            <FormControl fullWidth required disabled={!!editingCredit || companiesLoading}>
                                <InputLabel>Company</InputLabel>
                                <Select
                                    name="companyId"
                                    value={formData.companyId}
                                    onChange={handleFormChange}
                                    label="Company"
                                    disabled={companiesLoading || !!editingCredit}
                                >
                                    {companiesLoading ? (
                                        <MenuItem disabled>
                                            <CircularProgress size={20} sx={{ mr: 1 }} />
                                            Loading companies...
                                        </MenuItem>
                                    ) : (
                                        companies.map((company) => (
                                            <MenuItem key={company._id} value={company._id}>
                                                {company.companyName}
                                            </MenuItem>
                                        ))
                                    )}
                                </Select>
                            </FormControl>
                            <FormControl fullWidth>
                                <InputLabel>Credit Type</InputLabel>
                                <Select
                                    name="creditType"
                                    value={formData.creditType}
                                    onChange={handleFormChange}
                                    label="Credit Type"
                                >
                                    <MenuItem value="Given">Given</MenuItem>
                                    <MenuItem value="Used">Used</MenuItem>
                                    <MenuItem value="Adjusted">Adjusted</MenuItem>
                                </Select>
                            </FormControl>
                            <FormControlLabel
                                control={
                                    <Switch
                                        checked={Boolean(formData.unlimitedCredit)}
                                        onChange={(e) =>
                                            setFormData((prev) => ({
                                                ...prev,
                                                unlimitedCredit: e.target.checked,
                                            }))
                                        }
                                        color="success"
                                    />
                                }
                                label="Unlimited credit — employees can place unlimited orders"
                            />
                            <TextField
                                name="amount"
                                label="Amount (₹)"
                                type="number"
                                value={formData.amount}
                                onChange={handleFormChange}
                                fullWidth
                                required={!(formData.unlimitedCredit && formData.creditType === 'Given' && !editingCredit)}
                                disabled={Boolean(formData.unlimitedCredit) && formData.creditType === 'Given' && !editingCredit}
                                helperText={
                                    formData.unlimitedCredit
                                        ? 'Unlimited credit is on for this company. Employees can place orders without a balance limit.'
                                        : undefined
                                }
                                inputProps={{ min: 0, step: 0.01 }}
                            />
                            <FormControl fullWidth required>
                                <InputLabel>Credit For</InputLabel>
                                <Select
                                    name="creditCategory"
                                    value={formData.creditCategory || 'Sales'}
                                    onChange={handleFormChange}
                                    label="Credit For"
                                >
                                    <MenuItem value="Sales">Sales (Product purchase)</MenuItem>
                                    <MenuItem value="Service">Service</MenuItem>
                                    <MenuItem value="Rental">Rental</MenuItem>
                                </Select>
                            </FormControl>
                            <Typography variant="caption" color="text.secondary">
                                Only Sales credit can be used for product purchase checkout.
                            </Typography>
                            <TextField
                                name="description"
                                label="Description"
                                value={formData.description}
                                onChange={handleFormChange}
                                fullWidth
                                multiline
                                rows={3}
                            />

                            {(formData.creditType === 'Given' || formData.unlimitedCredit) && formData.companyId && (
                                <Box className="rounded-xl border border-[#cfeef8] bg-[#f7fafd] p-3">
                                    <Box className="flex flex-wrap items-center justify-between gap-2 mb-3">
                                        <Box>
                                            <Typography variant="subtitle1" className="font-semibold text-[#019ee3]">
                                                Who can use this credit
                                            </Typography>
                                            <Typography variant="body2" color="text.secondary">
                                                Approve or reject employees from the selected company.
                                                {formData.creditCategory === 'Sales'
                                                    ? ' Approved users can use this for product purchase.'
                                                    : ` This is ${formData.creditCategory} credit (not for product purchase).`}
                                            </Typography>
                                        </Box>
                                        <Box className="flex gap-2">
                                            <Button
                                                size="small"
                                                variant="outlined"
                                                color="success"
                                                startIcon={<CheckIcon />}
                                                onClick={handleApproveAllEmployees}
                                                disabled={!allowedEmployees.length}
                                            >
                                                Approve All
                                            </Button>
                                            <Button
                                                size="small"
                                                variant="outlined"
                                                color="error"
                                                startIcon={<CloseIcon />}
                                                onClick={handleRejectAllEmployees}
                                                disabled={!allowedEmployees.length}
                                            >
                                                Reject All
                                            </Button>
                                        </Box>
                                    </Box>

                                    {!allowedEmployees.length ? (
                                        <Typography variant="body2" color="text.secondary">
                                            No employees found for this company. Add contact persons on the company profile.
                                        </Typography>
                                    ) : (
                                        <div className="flex flex-col gap-2">
                                            {allowedEmployees.map((emp, index) => (
                                                <Box
                                                    key={`${employeeKey(emp)}-${index}`}
                                                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-white border border-[#e6fbff] px-3 py-2"
                                                >
                                                    <Box>
                                                        <Typography variant="body1" className="font-medium">
                                                            {emp.name || 'Unnamed'}
                                                        </Typography>
                                                        <Typography variant="body2" color="text.secondary">
                                                            {[emp.mobile, emp.email, emp.designation]
                                                                .filter(Boolean)
                                                                .join(' · ') || 'No contact details'}
                                                        </Typography>
                                                    </Box>
                                                    <Box className="flex items-center gap-2">
                                                        <Chip
                                                            size="small"
                                                            label={emp.status}
                                                            color={
                                                                emp.status === 'Approved'
                                                                    ? 'success'
                                                                    : emp.status === 'Rejected'
                                                                      ? 'error'
                                                                      : 'default'
                                                            }
                                                            variant={emp.status === 'Pending' ? 'outlined' : 'filled'}
                                                        />
                                                        <Button
                                                            size="small"
                                                            variant={emp.status === 'Approved' ? 'contained' : 'outlined'}
                                                            color="success"
                                                            startIcon={<CheckIcon />}
                                                            onClick={() => handleEmployeeStatus(index, 'Approved')}
                                                        >
                                                            Approve
                                                        </Button>
                                                        <Button
                                                            size="small"
                                                            variant={emp.status === 'Rejected' ? 'contained' : 'outlined'}
                                                            color="error"
                                                            startIcon={<CloseIcon />}
                                                            onClick={() => handleEmployeeStatus(index, 'Rejected')}
                                                        >
                                                            Reject
                                                        </Button>
                                                    </Box>
                                                </Box>
                                            ))}
                                        </div>
                                    )}
                                </Box>
                            )}
                        </div>
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={handleCloseModal} disabled={formLoading}>
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="contained"
                            color="primary"
                            disabled={formLoading}
                            className="bg-[#019ee3] hover:bg-[#017bb3]"
                        >
                            {formLoading ? 'Saving...' : (editingCredit ? 'Update' : 'Add')}
                        </Button>
                    </DialogActions>
                </form>
            </Dialog>
        </div>
    );
};

export default CreditManagement;
