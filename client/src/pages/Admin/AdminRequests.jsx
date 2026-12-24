import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import {
    Box,
    Button,
    Chip,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControl,
    InputLabel,
    MenuItem,
    Paper,
    Select,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
    Typography,
} from "@mui/material";
import { useAuth } from "../../context/auth";

const formatDate = (value) => (value ? new Date(value).toLocaleString() : "—");

const DetailRow = ({ label, value }) => (
    <div className="flex flex-col sm:flex-row sm:gap-3 py-1 border-b border-gray-100">
        <span className="text-sm text-gray-500 sm:w-40">{label}</span>
        <span className="text-sm font-medium text-gray-800">{value || "—"}</span>
    </div>
);

const renderAddresses = (addresses = []) =>
    addresses.length
        ? addresses.map((addr, index) => `${index + 1}. ${addr.address || ""} (${addr.pincode || ""})`).join("; ")
        : "—";

const renderContacts = (contacts = []) =>
    contacts.length
        ? contacts
              .map((person) =>
                  [person.name, person.mobile, person.email, person.designation, person.status]
                      .filter(Boolean)
                      .join(" / ")
              )
              .join("; ")
        : "—";

const changedFields = (current = {}, requested = {}) => {
    const keys = [
        "companyName",
        "billingAddress",
        "city",
        "state",
        "pincode",
        "gstNo",
        "invoiceType",
        "customerComplaint",
    ];
    const labels = {
        companyName: "Company name",
        billingAddress: "Billing address",
        city: "City",
        state: "State",
        pincode: "Pincode",
        gstNo: "GST No",
        invoiceType: "Invoice type",
        customerComplaint: "Customer complaint",
    };
    const rows = keys
        .filter((key) => requested[key] !== undefined && String(requested[key] || "") !== String(current[key] || ""))
        .map((key) => ({
            label: labels[key] || key,
            from: current[key] || "—",
            to: requested[key] || "—",
        }));

    if (requested.serviceDeliveryAddresses) {
        const from = renderAddresses(current.serviceDeliveryAddresses);
        const to = renderAddresses(requested.serviceDeliveryAddresses);
        if (from !== to) rows.push({ label: "Delivery addresses", from, to });
    }
    if (requested.contactPersons) {
        const from = renderContacts(current.contactPersons);
        const to = renderContacts(requested.contactPersons);
        if (from !== to) rows.push({ label: "Contact persons", from, to });
    }
    return rows;
};

const AdminRequests = () => {
    const { auth } = useAuth();
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("");
    const [requestType, setRequestType] = useState("");
    const [selected, setSelected] = useState(null);
    const [adminNote, setAdminNote] = useState("");
    const [updating, setUpdating] = useState(false);

    const fetchRequests = async () => {
        try {
            setLoading(true);
            const params = new URLSearchParams();
            if (status) params.set("status", status);
            if (requestType) params.set("requestType", requestType);
            if (search.trim()) params.set("search", search.trim());
            const { data } = await axios.get(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/company/requests?${params.toString()}`,
                { headers: { Authorization: auth.token } }
            );
            if (data?.success) {
                setRequests(data.requests || []);
            }
        } catch (error) {
            console.error("Error fetching requests:", error);
            toast.error(error.response?.data?.message || "Failed to fetch requests");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (auth?.token) fetchRequests();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [auth?.token, status, requestType]);

    const pendingCount = useMemo(
        () => requests.filter((item) => item.status === "Pending").length,
        [requests]
    );

    const handleReview = async (action) => {
        if (!selected?._id) return;
        try {
            setUpdating(true);
            const { data } = await axios.put(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/company/requests/${selected._id}/${action}`,
                { adminNote },
                { headers: { Authorization: auth.token } }
            );
            if (data?.success) {
                toast.success(data.message || "Request updated");
                setSelected(null);
                setAdminNote("");
                fetchRequests();
            } else {
                toast.error(data?.message || "Failed to update request");
            }
        } catch (error) {
            toast.error(error.response?.data?.message || "Failed to update request");
        } finally {
            setUpdating(false);
        }
    };

    const diffs = selected?.requestType === "company_change"
        ? changedFields(selected.companyDetails, selected.requestedChanges)
        : [];

    return (
        <div className="p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                <div>
                    <Typography variant="h5" sx={{ fontWeight: 700, color: "#019ee3" }}>
                        Requests
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        Company exit and company detail change requests from logged-in users.
                    </Typography>
                </div>
                <Chip label={`${pendingCount} pending`} color="warning" />
            </div>

            <Paper className="p-4 mb-4">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <TextField
                        size="small"
                        label="Search user / company"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && fetchRequests()}
                    />
                    <FormControl size="small">
                        <InputLabel>Status</InputLabel>
                        <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
                            <MenuItem value="">All</MenuItem>
                            <MenuItem value="Pending">Pending</MenuItem>
                            <MenuItem value="Approved">Approved</MenuItem>
                            <MenuItem value="Completed">Completed</MenuItem>
                            <MenuItem value="Rejected">Rejected</MenuItem>
                        </Select>
                    </FormControl>
                    <FormControl size="small">
                        <InputLabel>Type</InputLabel>
                        <Select label="Type" value={requestType} onChange={(e) => setRequestType(e.target.value)}>
                            <MenuItem value="">All</MenuItem>
                            <MenuItem value="exit">Exit company</MenuItem>
                            <MenuItem value="company_change">Company change</MenuItem>
                        </Select>
                    </FormControl>
                    <Button variant="contained" onClick={fetchRequests}>
                        Search
                    </Button>
                </div>
            </Paper>

            {loading ? (
                <Box display="flex" justifyContent="center" py={6}>
                    <CircularProgress />
                </Box>
            ) : (
                <TableContainer component={Paper}>
                    <Table size="small">
                        <TableHead>
                            <TableRow>
                                <TableCell>Date</TableCell>
                                <TableCell>User</TableCell>
                                <TableCell>Company</TableCell>
                                <TableCell>Type</TableCell>
                                <TableCell>New change</TableCell>
                                <TableCell>Status</TableCell>
                                <TableCell align="right">Action</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {requests.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={7} align="center">
                                        No requests found
                                    </TableCell>
                                </TableRow>
                            ) : (
                                requests.map((item) => (
                                    <TableRow key={item._id} hover>
                                        <TableCell>{formatDate(item.createdAt)}</TableCell>
                                        <TableCell>
                                            <div className="font-medium">{item.userDetails?.name || item.userId?.name || "—"}</div>
                                            <div className="text-xs text-gray-500">
                                                {item.userDetails?.phone || item.userId?.phone || "—"}
                                            </div>
                                            <div className="text-xs text-gray-500">
                                                {item.userDetails?.email || item.userId?.email || "—"}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            {item.companyDetails?.companyName || item.companyId?.companyName || "—"}
                                        </TableCell>
                                        <TableCell>
                                            {item.requestType === "exit" ? "Exit company" : "Company change"}
                                        </TableCell>
                                        <TableCell>
                                            {item.requestType === "exit"
                                                ? `Employee status → ${item.contactStatus || "Exiting"}`
                                                : item.requestedChanges?.companyName || "Company details"}
                                        </TableCell>
                                        <TableCell>
                                            <Chip
                                                size="small"
                                                label={item.status}
                                                color={
                                                    item.status === "Pending"
                                                        ? "warning"
                                                        : item.status === "Rejected"
                                                          ? "error"
                                                          : "success"
                                                }
                                            />
                                        </TableCell>
                                        <TableCell align="right">
                                            <Button
                                                size="small"
                                                onClick={() => {
                                                    setSelected(item);
                                                    setAdminNote(item.adminNote || "");
                                                }}
                                            >
                                                View
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}

            <Dialog open={Boolean(selected)} onClose={() => !updating && setSelected(null)} fullWidth maxWidth="md">
                <DialogTitle>
                    {selected?.requestType === "exit" ? "Exit company request" : "Company change request"}
                </DialogTitle>
                <DialogContent>
                    <Typography variant="subtitle2" sx={{ mt: 1, mb: 1 }}>
                        Login user details
                    </Typography>
                    <DetailRow label="Name" value={selected?.userDetails?.name || selected?.userId?.name} />
                    <DetailRow label="Email" value={selected?.userDetails?.email || selected?.userId?.email} />
                    <DetailRow label="Phone" value={selected?.userDetails?.phone || selected?.userId?.phone} />

                    <Typography variant="subtitle2" sx={{ mt: 3, mb: 1 }}>
                        Company details
                    </Typography>
                    <DetailRow label="Company" value={selected?.companyDetails?.companyName} />
                    <DetailRow label="GST" value={selected?.companyDetails?.gstNo} />
                    <DetailRow label="Billing Address" value={selected?.companyDetails?.billingAddress} />
                    <DetailRow
                        label="City / State"
                        value={[selected?.companyDetails?.city, selected?.companyDetails?.state, selected?.companyDetails?.pincode]
                            .filter(Boolean)
                            .join(", ")}
                    />
                    <DetailRow label="Contacts" value={renderContacts(selected?.companyDetails?.contactPersons)} />

                    {selected?.requestType === "exit" ? (
                        <>
                            <Typography variant="subtitle2" sx={{ mt: 3, mb: 1 }}>
                                Requested change
                            </Typography>
                            <DetailRow label="Employee status" value={selected?.contactStatus || "Exiting"} />
                            <DetailRow label="Comment" value={selected?.comment} />
                        </>
                    ) : (
                        <>
                            <Typography variant="subtitle2" sx={{ mt: 3, mb: 1 }}>
                                New change
                            </Typography>
                            {diffs.length === 0 ? (
                                <Typography variant="body2" color="text.secondary">
                                    Requested details are the same as current company details.
                                </Typography>
                            ) : (
                                diffs.map((row) => (
                                    <div key={row.label} className="mb-2 p-2 rounded bg-amber-50 border border-amber-100">
                                        <div className="text-xs uppercase tracking-wide text-gray-500">{row.label}</div>
                                        <div className="text-sm text-gray-600">Current: {row.from}</div>
                                        <div className="text-sm font-medium text-gray-900">Requested: {row.to}</div>
                                    </div>
                                ))
                            )}
                            <DetailRow label="Comment" value={selected?.comment} />
                        </>
                    )}

                    {selected?.status === "Pending" && (
                        <TextField
                            fullWidth
                            sx={{ mt: 2 }}
                            multiline
                            minRows={2}
                            label="Admin note"
                            value={adminNote}
                            onChange={(e) => setAdminNote(e.target.value)}
                        />
                    )}
                    {selected?.adminNote && selected?.status !== "Pending" ? (
                        <DetailRow label="Admin note" value={selected.adminNote} />
                    ) : null}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setSelected(null)} disabled={updating}>
                        Close
                    </Button>
                    {selected?.status === "Pending" && (
                        <>
                            <Button color="error" onClick={() => handleReview("reject")} disabled={updating}>
                                Reject
                            </Button>
                            <Button variant="contained" onClick={() => handleReview("approve")} disabled={updating}>
                                {selected.requestType === "exit" ? "Mark Exited" : "Approve & Apply"}
                            </Button>
                        </>
                    )}
                </DialogActions>
            </Dialog>
        </div>
    );
};

export default AdminRequests;
