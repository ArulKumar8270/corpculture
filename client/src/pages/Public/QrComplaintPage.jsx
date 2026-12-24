import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { engagementApi, uploadEngagementFile } from "../../utils/engagementApi";
import SeoData from "../../SEO/SeoData";
import { useAuth } from "../../context/auth";
import { CustomerServiceLoginCard, EngagementHero, Field, ui } from "../../components/Engagement/engagementUi";

const CATEGORIES = ["Printer & Toner", "Computer Service", "AC", "CCTV & Network"];

const emptyForm = {
    customerKind: "",
    category: "",
    name: "",
    mobile: "",
    mailId: "",
    complaintBox: "",
    errorImageUrl: "",
    department: "",
    productDetails: "",
    otherAddOnBoxes: "",
    companyName: "",
};

const QrComplaintPage = () => {
    const { companyId } = useParams();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const { auth, isContextLoading } = useAuth();
    const [company, setCompany] = useState(null);
    const [companies, setCompanies] = useState([]);
    const [search, setSearch] = useState("");
    const [form, setForm] = useState(emptyForm);
    const [returning, setReturning] = useState(false);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const selectedCompanyId = companyId || searchParams.get("companyId") || "";

    useEffect(() => {
        const load = async () => {
            try {
                if (selectedCompanyId) {
                    const { data } = await engagementApi.qrCompany(selectedCompanyId);
                    setCompany(data.company);
                    setForm((prev) => ({ ...prev, companyName: data.company?.companyName || "" }));
                } else if (auth?.token) {
                    const { data } = await engagementApi.qrCompanies(search, auth.token);
                    setCompanies(data.companies || []);
                } else {
                    setCompanies([]);
                }
            } catch (error) {
                toast.error(error.response?.data?.message || "Unable to load QR page");
            }
        };
        if (!isContextLoading) load();
    }, [selectedCompanyId, search, auth?.token, isContextLoading]);

    const lookupExisting = async (mobile) => {
        if (String(mobile).replace(/\D/g, "").length !== 10) return;
        try {
            const { data } = await engagementApi.qrLookup({
                mobile,
                companyId: selectedCompanyId || undefined,
            });
            setReturning(Boolean(data.returning));
            if (data.returning && data.details) {
                setForm((prev) => ({
                    ...prev,
                    name: data.details.name || prev.name,
                    mailId: data.details.mailId || prev.mailId,
                    department: data.details.department || prev.department,
                    productDetails: data.details.productDetails || prev.productDetails,
                }));
                toast.success("Existing customer found. Mobile number is enough for saved details.");
            } else if (data.details) {
                setForm((prev) => ({
                    ...prev,
                    name: data.details.name || prev.name,
                    mailId: data.details.mailId || prev.mailId,
                    department: data.details.department || prev.department,
                }));
            }
        } catch (error) {
            toast.error(error.response?.data?.message || "Lookup failed");
        }
    };

    const onChange = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
        if (name === "mobile" && form.customerKind === "Existing") lookupExisting(value);
        if (name === "customerKind") setReturning(false);
    };

    const onFile = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            setUploading(true);
            const url = await uploadEngagementFile(file);
            setForm((prev) => ({ ...prev, errorImageUrl: url }));
            toast.success("File uploaded");
        } catch {
            toast.error("Upload failed");
        } finally {
            setUploading(false);
        }
    };

    const canUseShortForm = form.customerKind === "Existing" && returning;

    const submit = async (e) => {
        e.preventDefault();
        if (!form.customerKind || !form.category) {
            toast.error("Select customer type and category");
            return;
        }
        try {
            setSaving(true);
            await engagementApi.createQrComplaint({
                ...form,
                companyId: selectedCompanyId || undefined,
                companyName: company?.companyName || form.companyName || "Corpculture",
            });
            toast.success("Complaint sent to IT Department");
            setForm({ ...emptyForm, companyName: company?.companyName || "" });
            setReturning(false);
            navigate("/qr/edit");
        } catch (error) {
            toast.error(error.response?.data?.message || "Submit failed");
        } finally {
            setSaving(false);
        }
    };

    const title = useMemo(
        () => (company?.companyName ? `${company.companyName} Complaint` : "Customer Complaint"),
        [company]
    );

    if (!selectedCompanyId) {
        return (
            <div className={ui.page}>
                <SeoData title="Company QR Complaint" />
                <div className={ui.wrap}>
                    <EngagementHero eyebrow="QR Complaint" title="Company-wise QR Complaint" subtitle="Select a company linked to your login to open the customer complaint form." />
                    {!auth?.token ? (
                        <CustomerServiceLoginCard />
                    ) : (
                        <>
                            <input className={`${ui.input} mb-4`} placeholder="Search company" value={search} onChange={(e) => setSearch(e.target.value)} />
                            <div className="grid gap-3 md:grid-cols-2">
                                {companies.map((item) => (
                                    <button key={item._id} className={`${ui.card} text-left hover:border-[#019ee3]`} onClick={() => navigate(`/qr/${item._id}`)}>
                                        <div className="font-bold text-slate-800">{item.companyName}</div>
                                        <div className="text-sm text-slate-500">{item.city}</div>
                                    </button>
                                ))}
                            </div>
                            {companies.length === 0 && <div className={`${ui.card} text-slate-500`}>No companies are linked to your login.</div>}
                        </>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className={ui.page}>
            <SeoData title={title} />
            <div className={ui.wrap}>
                <EngagementHero
                    eyebrow="QR code for customer complaint"
                    title={title}
                    subtitle="Submit the complaint to the IT Department."
                    actions={<button type="button" className="bg-white/15 border border-white/40 rounded-xl px-3 py-2 text-sm font-semibold" onClick={() => navigate("/qr/edit")}>Edit existing complaint</button>}
                />
                <form className={`${ui.card} grid grid-cols-1 md:grid-cols-2 gap-4`} onSubmit={submit}>
                    <Field label="Customer Type">
                        <select name="customerKind" value={form.customerKind} onChange={onChange} className={ui.input}>
                            <option value="">Select</option>
                            <option value="New">New Customer</option>
                            <option value="Existing">Existing Customer</option>
                            <option value="OneTime">One Time Request</option>
                        </select>
                    </Field>
                    <Field label="Category">
                        <select name="category" value={form.category} onChange={onChange} className={ui.input}>
                            <option value="">Select</option>
                            {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
                        </select>
                    </Field>
                    <Field label="Mobile No">
                        <input name="mobile" value={form.mobile} onChange={onChange} className={ui.input} />
                    </Field>
                    {!canUseShortForm && (
                        <>
                            <Field label="Name"><input name="name" value={form.name} onChange={onChange} className={ui.input} /></Field>
                            <Field label="Mail ID"><input name="mailId" value={form.mailId} onChange={onChange} className={ui.input} /></Field>
                            <Field label="Department"><input name="department" value={form.department} onChange={onChange} className={ui.input} /></Field>
                            <Field label="Product Details" className="md:col-span-2"><input name="productDetails" value={form.productDetails} onChange={onChange} className={ui.input} /></Field>
                        </>
                    )}
                    {canUseShortForm && <div className="md:col-span-2 rounded-xl bg-[#eef8d8] text-[#3f6b12] text-sm px-3 py-2">Existing customer found. Mobile number is enough for saved details.</div>}
                    <Field label="Complaint Box" className="md:col-span-2">
                        <textarea name="complaintBox" value={form.complaintBox} onChange={onChange} className={ui.input} rows={3} />
                    </Field>
                    <Field label="Error & Complaint Upload" className="md:col-span-2">
                        <input type="file" accept="image/*,video/*" onChange={onFile} className="font-normal" />
                        {uploading && <span className="text-xs text-slate-500">Uploading...</span>}
                        {form.errorImageUrl && <a href={form.errorImageUrl} className="text-xs text-[#019ee3]" target="_blank" rel="noreferrer">View upload</a>}
                    </Field>
                    <Field label="Other Add On Boxes Required" className="md:col-span-2">
                        <input name="otherAddOnBoxes" value={form.otherAddOnBoxes} onChange={onChange} className={ui.input} />
                    </Field>
                    <button disabled={saving} className={`${ui.btn} md:col-span-2`}>{saving ? "Submitting..." : "Submit to IT Department"}</button>
                </form>
            </div>
        </div>
    );
};

export default QrComplaintPage;
