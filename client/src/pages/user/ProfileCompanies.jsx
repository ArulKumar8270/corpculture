import { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import {
    Box,
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Grid,
    IconButton,
    TextField,
    Typography,
    CircularProgress,
    FormControlLabel,
    Checkbox,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import { useAuth } from "../../context/auth";

const emptyAddress = { address: "", pincode: "" };
const emptyContact = {
    name: "",
    mobile: "",
    email: "",
    designation: "",
    dob: "",
    canReceiveCreditOtp: false,
};

const toFormState = (company = {}) => ({
    companyName: company.companyName || "",
    billingAddress: company.billingAddress || "",
    city: company.city || "",
    state: company.state || "",
    pincode: company.pincode || "",
    gstNo: company.gstNo || "",
    invoiceType: company.invoiceType || "Corpculture Invoice",
    customerComplaint: company.customerComplaint || "",
    serviceDeliveryAddresses:
        company.serviceDeliveryAddresses?.length > 0
            ? company.serviceDeliveryAddresses.map((addr) => ({
                  address: addr.address || "",
                  pincode: addr.pincode || "",
              }))
            : [{ ...emptyAddress }],
    contactPersons:
        company.contactPersons?.length > 0
            ? company.contactPersons.map((person) => ({
                  name: person.name || "",
                  mobile: person.mobile || "",
                  email: person.email || "",
                  designation: person.designation || "",
                  dob: person.dob || "",
                  canReceiveCreditOtp: Boolean(person.canReceiveCreditOtp),
                  status: person.status || "Active",
              }))
            : [{ ...emptyContact }],
});

const ProfileCompanies = () => {
    const { auth, selectedCompany, setSelectedCompany, setIsCompanyEnabled, setRefetch, refetch } = useAuth();
    const [companies, setCompanies] = useState([]);
    const [loading, setLoading] = useState(false);
    const [exitCompany, setExitCompany] = useState(null);
    const [exitComment, setExitComment] = useState("");
    const [exiting, setExiting] = useState(false);
    const [changeCompany, setChangeCompany] = useState(null);
    const [changeForm, setChangeForm] = useState(toFormState());
    const [comment, setComment] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const fetchCompanies = async () => {
        if (!auth?.token || !auth?.user?.phone) {
            setCompanies([]);
            return;
        }
        try {
            setLoading(true);
            const { data } = await axios.get(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/company/my-companies`,
                { headers: { Authorization: auth.token } }
            );
            if (data?.success) {
                setCompanies(data.companies || []);
            }
        } catch (error) {
            console.error("Error fetching profile companies:", error);
            setCompanies([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchCompanies();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [auth?.token, auth?.user?.phone, refetch]);

    const refreshCompanyState = () => {
        setIsCompanyEnabled(true);
        setRefetch(!refetch);
        fetchCompanies();
    };

    const handleExit = async () => {
        if (!exitCompany?._id) return;
        try {
            setExiting(true);
            const { data } = await axios.post(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/company/exit/${exitCompany._id}`,
                { comment: exitComment },
                { headers: { Authorization: auth.token } }
            );
            if (data?.success) {
                toast.success(data.message || "Exited company successfully");
                if (String(selectedCompany) === String(exitCompany._id)) {
                    setSelectedCompany("");
                }
                setExitCompany(null);
                setExitComment("");
                refreshCompanyState();
            } else {
                toast.error(data?.message || "Failed to exit company");
            }
        } catch (error) {
            toast.error(error.response?.data?.message || "Failed to exit company");
        } finally {
            setExiting(false);
        }
    };

    const openChangeDialog = (company) => {
        setChangeCompany(company);
        setChangeForm(toFormState(company));
        setComment("");
    };

    const handleChangeSubmit = async () => {
        if (!changeCompany?._id) return;
        if (!comment.trim()) {
            toast.error("Please add a comment for the admin");
            return;
        }
        if (!changeForm.companyName || !changeForm.billingAddress || !changeForm.city || !changeForm.state || !changeForm.pincode) {
            toast.error("Please fill in all required company details");
            return;
        }
        try {
            setSubmitting(true);
            const { data } = await axios.post(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/company/change-request/${changeCompany._id}`,
                {
                    comment: comment.trim(),
                    requestedChanges: {
                        ...changeForm,
                        serviceDeliveryAddresses: changeForm.serviceDeliveryAddresses.filter(
                            (addr) => addr.address.trim() && addr.pincode.trim()
                        ),
                        contactPersons: changeForm.contactPersons.filter(
                            (person) => person.name.trim() && person.mobile.trim()
                        ),
                    },
                },
                { headers: { Authorization: auth.token } }
            );
            if (data?.success) {
                toast.success(data.message || "Request sent to admin");
                setChangeCompany(null);
                fetchCompanies();
            } else {
                toast.error(data?.message || "Failed to send request");
            }
        } catch (error) {
            toast.error(error.response?.data?.message || "Failed to send request");
        } finally {
            setSubmitting(false);
        }
    };

    if (!auth?.user || Number(auth?.user?.role) === 1) {
        return null;
    }

    return (
        <div className="w-full bg-white p-6 rounded-lg shadow-sm border border-gray-200">
            <div className="flex justify-between items-center mb-4">
                <div>
                    <div className="font-semibold text-lg text-gray-700">My Companies</div>
                    <p className="text-sm text-gray-500 mt-1">
                        Companies linked to your login. Exit only affects that company.
                    </p>
                </div>
            </div>

            {loading ? (
                <div className="flex justify-center py-6">
                    <CircularProgress size={28} />
                </div>
            ) : companies.length === 0 ? (
                <p className="text-sm text-gray-500">No companies linked to this login.</p>
            ) : (
                <div className="flex flex-col gap-4">
                    {companies.map((company) => (
                        <div
                            key={company._id}
                            className="border border-gray-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3"
                        >
                            <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <h4 className="font-semibold text-gray-800">{company.companyName}</h4>
                                    <Chip size="small" label="Active" color="success" />
                                    {company.hasPendingChangeRequest && (
                                        <Chip size="small" label="Change request pending" color="warning" />
                                    )}
                                </div>
                                <p className="text-sm text-gray-600 mt-1">
                                    {[company.billingAddress, company.city, company.state, company.pincode]
                                        .filter(Boolean)
                                        .join(", ")}
                                </p>
                                {company.gstNo ? (
                                    <p className="text-xs text-gray-500 mt-1">GST: {company.gstNo}</p>
                                ) : null}
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <Button
                                    size="small"
                                    variant="outlined"
                                    onClick={() => openChangeDialog(company)}
                                    disabled={company.hasPendingChangeRequest}
                                >
                                    Request Change
                                </Button>
                                <Button
                                    size="small"
                                    variant="outlined"
                                    color="error"
                                    onClick={() => {
                                        setExitCompany(company);
                                        setExitComment("");
                                    }}
                                >
                                    Exit
                                </Button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <Dialog open={Boolean(exitCompany)} onClose={() => !exiting && setExitCompany(null)} fullWidth maxWidth="sm">
                <DialogTitle>Exit {exitCompany?.companyName}</DialogTitle>
                <DialogContent>
                    <Typography variant="body2" sx={{ mb: 2 }}>
                        Your employee status will change to Exiting only for this company. Other companies will stay unchanged.
                    </Typography>
                    <TextField
                        fullWidth
                        multiline
                        minRows={3}
                        label="Comment (optional)"
                        value={exitComment}
                        onChange={(e) => setExitComment(e.target.value)}
                    />
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setExitCompany(null)} disabled={exiting}>
                        Cancel
                    </Button>
                    <Button color="error" variant="contained" onClick={handleExit} disabled={exiting}>
                        {exiting ? "Exiting..." : "Exit Company"}
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog open={Boolean(changeCompany)} onClose={() => !submitting && setChangeCompany(null)} fullWidth maxWidth="md">
                <DialogTitle>Request company detail change</DialogTitle>
                <DialogContent>
                    <Typography variant="body2" sx={{ mb: 2 }}>
                        Update the details you want changed and add a comment for admin.
                    </Typography>
                    <Grid container spacing={2} sx={{ mt: 0.5 }}>
                        <Grid item xs={12} sm={6}>
                            <TextField
                                fullWidth
                                size="small"
                                label="Company Name"
                                value={changeForm.companyName}
                                onChange={(e) => setChangeForm((prev) => ({ ...prev, companyName: e.target.value }))}
                                required
                            />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                            <TextField
                                fullWidth
                                size="small"
                                label="GST No"
                                value={changeForm.gstNo}
                                onChange={(e) => setChangeForm((prev) => ({ ...prev, gstNo: e.target.value }))}
                            />
                        </Grid>
                        <Grid item xs={12}>
                            <TextField
                                fullWidth
                                size="small"
                                label="Billing Address"
                                value={changeForm.billingAddress}
                                onChange={(e) => setChangeForm((prev) => ({ ...prev, billingAddress: e.target.value }))}
                                required
                                multiline
                                minRows={2}
                            />
                        </Grid>
                        <Grid item xs={12} sm={4}>
                            <TextField
                                fullWidth
                                size="small"
                                label="City"
                                value={changeForm.city}
                                onChange={(e) => setChangeForm((prev) => ({ ...prev, city: e.target.value }))}
                                required
                            />
                        </Grid>
                        <Grid item xs={12} sm={4}>
                            <TextField
                                fullWidth
                                size="small"
                                label="State"
                                value={changeForm.state}
                                onChange={(e) => setChangeForm((prev) => ({ ...prev, state: e.target.value }))}
                                required
                            />
                        </Grid>
                        <Grid item xs={12} sm={4}>
                            <TextField
                                fullWidth
                                size="small"
                                label="Pincode"
                                value={changeForm.pincode}
                                onChange={(e) => setChangeForm((prev) => ({ ...prev, pincode: e.target.value }))}
                                required
                            />
                        </Grid>
                        {changeForm.serviceDeliveryAddresses.map((addr, index) => (
                            <Grid item xs={12} key={`addr-${index}`}>
                                <Box sx={{ display: "flex", gap: 1, alignItems: "flex-start" }}>
                                    <TextField
                                        fullWidth
                                        size="small"
                                        label={`Delivery Address ${index + 1}`}
                                        value={addr.address}
                                        onChange={(e) => {
                                            const next = [...changeForm.serviceDeliveryAddresses];
                                            next[index] = { ...next[index], address: e.target.value };
                                            setChangeForm((prev) => ({ ...prev, serviceDeliveryAddresses: next }));
                                        }}
                                    />
                                    <TextField
                                        size="small"
                                        label="Pincode"
                                        value={addr.pincode}
                                        sx={{ width: 140 }}
                                        onChange={(e) => {
                                            const next = [...changeForm.serviceDeliveryAddresses];
                                            next[index] = { ...next[index], pincode: e.target.value };
                                            setChangeForm((prev) => ({ ...prev, serviceDeliveryAddresses: next }));
                                        }}
                                    />
                                    {changeForm.serviceDeliveryAddresses.length > 1 && (
                                        <IconButton
                                            color="error"
                                            onClick={() =>
                                                setChangeForm((prev) => ({
                                                    ...prev,
                                                    serviceDeliveryAddresses: prev.serviceDeliveryAddresses.filter((_, i) => i !== index),
                                                }))
                                            }
                                        >
                                            <DeleteIcon />
                                        </IconButton>
                                    )}
                                </Box>
                            </Grid>
                        ))}
                        <Grid item xs={12}>
                            <Button
                                size="small"
                                startIcon={<AddIcon />}
                                onClick={() =>
                                    setChangeForm((prev) => ({
                                        ...prev,
                                        serviceDeliveryAddresses: [...prev.serviceDeliveryAddresses, { ...emptyAddress }],
                                    }))
                                }
                            >
                                Add address
                            </Button>
                        </Grid>
                        {changeForm.contactPersons.map((person, index) => (
                            <Grid item xs={12} key={`person-${index}`}>
                                <Grid container spacing={1}>
                                    <Grid item xs={12} sm={3}>
                                        <TextField
                                            fullWidth
                                            size="small"
                                            label="Contact Name"
                                            value={person.name}
                                            onChange={(e) => {
                                                const next = [...changeForm.contactPersons];
                                                next[index] = { ...next[index], name: e.target.value };
                                                setChangeForm((prev) => ({ ...prev, contactPersons: next }));
                                            }}
                                        />
                                    </Grid>
                                    <Grid item xs={12} sm={3}>
                                        <TextField
                                            fullWidth
                                            size="small"
                                            label="Mobile"
                                            value={person.mobile}
                                            onChange={(e) => {
                                                const next = [...changeForm.contactPersons];
                                                next[index] = { ...next[index], mobile: e.target.value };
                                                setChangeForm((prev) => ({ ...prev, contactPersons: next }));
                                            }}
                                        />
                                    </Grid>
                                    <Grid item xs={12} sm={3}>
                                        <TextField
                                            fullWidth
                                            size="small"
                                            label="Email"
                                            value={person.email}
                                            onChange={(e) => {
                                                const next = [...changeForm.contactPersons];
                                                next[index] = { ...next[index], email: e.target.value };
                                                setChangeForm((prev) => ({ ...prev, contactPersons: next }));
                                            }}
                                        />
                                    </Grid>
                                    <Grid item xs={12} sm={2}>
                                        <TextField
                                            fullWidth
                                            size="small"
                                            label="Designation"
                                            value={person.designation}
                                            onChange={(e) => {
                                                const next = [...changeForm.contactPersons];
                                                next[index] = { ...next[index], designation: e.target.value };
                                                setChangeForm((prev) => ({ ...prev, contactPersons: next }));
                                            }}
                                        />
                                    </Grid>
                                    <Grid item xs={12} sm={1}>
                                        {changeForm.contactPersons.length > 1 && (
                                            <IconButton
                                                color="error"
                                                onClick={() =>
                                                    setChangeForm((prev) => ({
                                                        ...prev,
                                                        contactPersons: prev.contactPersons.filter((_, i) => i !== index),
                                                    }))
                                                }
                                            >
                                                <DeleteIcon />
                                            </IconButton>
                                        )}
                                    </Grid>
                                    <Grid item xs={12}>
                                        <FormControlLabel
                                            control={
                                                <Checkbox
                                                    size="small"
                                                    checked={Boolean(person.canReceiveCreditOtp)}
                                                    onChange={(e) => {
                                                        const next = [...changeForm.contactPersons];
                                                        next[index] = { ...next[index], canReceiveCreditOtp: e.target.checked };
                                                        setChangeForm((prev) => ({ ...prev, contactPersons: next }));
                                                    }}
                                                />
                                            }
                                            label="Can receive credit OTP"
                                        />
                                    </Grid>
                                </Grid>
                            </Grid>
                        ))}
                        <Grid item xs={12}>
                            <Button
                                size="small"
                                startIcon={<AddIcon />}
                                onClick={() =>
                                    setChangeForm((prev) => ({
                                        ...prev,
                                        contactPersons: [...prev.contactPersons, { ...emptyContact }],
                                    }))
                                }
                            >
                                Add contact
                            </Button>
                        </Grid>
                        <Grid item xs={12}>
                            <TextField
                                fullWidth
                                required
                                multiline
                                minRows={3}
                                label="Comment for admin"
                                value={comment}
                                onChange={(e) => setComment(e.target.value)}
                            />
                        </Grid>
                    </Grid>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setChangeCompany(null)} disabled={submitting}>
                        Cancel
                    </Button>
                    <Button variant="contained" onClick={handleChangeSubmit} disabled={submitting}>
                        {submitting ? "Sending..." : "Send Request"}
                    </Button>
                </DialogActions>
            </Dialog>
        </div>
    );
};

export default ProfileCompanies;
