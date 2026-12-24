import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { engagementApi, uploadEngagementFile } from "../../utils/engagementApi";
import SeoData from "../../SEO/SeoData";
import { useAuth } from "../../context/auth";
import { Badge, CustomerServiceLoginCard, EngagementHero, ui } from "../../components/Engagement/engagementUi";

const PRODUCTS = ["AC", "Printer", "Computer", "Projector", "CCTV Camera"];
const PAYMENTS = ["UPI or QR", "Netbanking", "Cheque", "Debit or Credit Cards", "Corpculture Credit"];

const VideoServicePage = () => {
    const { auth, isContextLoading } = useAuth();
    const [settings, setSettings] = useState(null);
    const [companies, setCompanies] = useState([]);
    const [form, setForm] = useState({
        customerName: "",
        mobile: "",
        email: "",
        companyId: "",
        companyName: "",
        productType: "Printer",
        model: "",
        problemSubject: "",
        videoUrl: "",
        paymentRequired: true,
    });
    const [cases, setCases] = useState([]);
    const [companyCases, setCompanyCases] = useState([]);
    const [companyPeople, setCompanyPeople] = useState([]);
    const [uploading, setUploading] = useState(false);
    const [editing, setEditing] = useState(null);
    const [cheque, setCheque] = useState({});

    useEffect(() => {
        engagementApi.videoSettings().then(({ data }) => {
            setSettings(data.settings);
            setForm((prev) => ({ ...prev, paymentRequired: Boolean(data.settings?.videoChargesEnabled) }));
        }).catch(() => {});
    }, []);

    useEffect(() => {
        if (isContextLoading) return;
        if (!auth?.token) {
            setCompanies([]);
            return;
        }
        engagementApi.qrCompanies("", auth.token).then(({ data }) => setCompanies(data.companies || [])).catch(() => setCompanies([]));
    }, [auth?.token, isContextLoading]);

    const loadCases = async (mobile) => {
        if (String(mobile).replace(/\D/g, "").length !== 10) return;
        const { data } = await engagementApi.videoCasesByMobile(mobile, auth?.token);
        setCases(data.cases || []);
    };

    const loadCompany = async (companyId) => {
        if (!companyId) {
            setCompanyCases([]);
            setCompanyPeople([]);
            return;
        }
        const { data } = await engagementApi.videoCasesByCompany(companyId, auth?.token);
        setCompanyCases(data.cases || []);
        setCompanyPeople(data.company?.contactPersons || []);
        setForm((prev) => ({ ...prev, companyId, companyName: data.company?.companyName || prev.companyName }));
    };

    const onChange = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
        if (name === "mobile") loadCases(value).catch(() => {});
        if (name === "companyId") loadCompany(value).catch(() => {});
    };

    const onFile = async (e, setter) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            setUploading(true);
            const url = await uploadEngagementFile(file);
            setter(url);
            toast.success("Video uploaded");
        } catch {
            toast.error("Video upload failed");
        } finally {
            setUploading(false);
        }
    };

    const submit = async (e) => {
        e.preventDefault();
        try {
            await engagementApi.createVideoCase(form, auth?.token);
            toast.success("Video submitted");
            await loadCases(form.mobile);
            if (form.companyId) await loadCompany(form.companyId);
        } catch (error) {
            toast.error(error.response?.data?.message || "Submit failed");
        }
    };

    const pay = async (item, paymentMethod, kind = "video") => {
        try {
            const { data } = await engagementApi.payVideoCase(item._id, {
                mobile: form.mobile || item.mobile,
                paymentMethod,
                kind,
                chequeNumber: cheque[`${item._id}-${kind}`] || "",
                frontendURL: window.location.origin,
            });
            if (data.paymentUrl) {
                localStorage.setItem("videoHdfcOrderId", data.hdfcOrderId || "");
                window.location.href = data.paymentUrl;
                return;
            }
            toast.success(data.message || "Payment updated");
            await loadCases(form.mobile || item.mobile);
        } catch (error) {
            toast.error(error.response?.data?.message || "Payment failed");
        }
    };

    const confirmPay = async (item) => {
        const orderId = item.remainingHdfcOrderId || item.videoHdfcOrderId || localStorage.getItem("videoHdfcOrderId");
        if (!orderId) {
            toast.error("No payment order to confirm");
            return;
        }
        try {
            const { data } = await engagementApi.confirmVideoPayment(orderId);
            toast.success(data.paid ? "Payment successful" : `Payment status: ${data.status || "Pending"}`);
            await loadCases(form.mobile || item.mobile);
        } catch (error) {
            toast.error(error.response?.data?.message || "Payment confirmation failed");
        }
    };

    const saveEdit = async () => {
        try {
            await engagementApi.editVideoCase(editing._id, { ...editing, mobile: form.mobile || editing.mobile }, auth?.token);
            toast.success("Video case updated");
            setEditing(null);
            await loadCases(form.mobile || editing.mobile);
        } catch (error) {
            toast.error(error.response?.data?.message || "Update failed");
        }
    };

    const renderPayButtons = (item, kind) => (
        <div className="grid gap-2 mt-3">
            <input
                className={ui.input}
                placeholder="Cheque number if paying by cheque"
                value={cheque[`${item._id}-${kind}`] || ""}
                onChange={(e) => setCheque((prev) => ({ ...prev, [`${item._id}-${kind}`]: e.target.value }))}
            />
            <div className="flex flex-wrap gap-2">
                {PAYMENTS.filter((method) => method !== "Corpculture Credit" || settings?.videoCreditOptionEnabled).map((method) => (
                    <button key={`${kind}-${method}`} type="button" className={ui.btnGhost} onClick={() => pay(item, method, kind)}>
                        {method}
                    </button>
                ))}
            </div>
        </div>
    );

    if (settings && settings.videoUploadEnabled === false) {
        return (
            <div className={ui.page}>
                <div className={`${ui.wrap} ${ui.card}`}>Video upload is currently turned off.</div>
            </div>
        );
    }

    return (
        <div className={ui.page}>
            <SeoData title="Video Service" />
            <div className={ui.wrap}>
                <EngagementHero eyebrow="Customer and engineer" title="Video Functionality" subtitle="Select a company linked to your login, upload the product video, and complete payment if charges apply." />
                {!auth?.token ? (
                    <div className="mb-4">
                        <CustomerServiceLoginCard message="Login to see companies linked to your account." />
                    </div>
                ) : (
                <div className={`${ui.card} mb-4 grid gap-3`}>
                    <div className="font-bold text-slate-800">Your companies</div>
                    <select name="companyId" value={form.companyId} onChange={onChange} className={ui.input}>
                        <option value="">Select company</option>
                        {companies.map((company) => <option key={company._id} value={company._id}>{company.companyName}</option>)}
                    </select>
                    {companies.length === 0 && <div className="text-sm text-slate-500">No companies are linked to your login.</div>}
                    {companyPeople.length > 0 && (
                        <div className="grid sm:grid-cols-2 gap-2">
                            {companyPeople.map((person) => (
                                <button
                                    key={`${person.mobile}-${person.name}`}
                                    type="button"
                                    className="text-left rounded-xl border border-[#d7eef8] px-3 py-2 hover:border-[#019ee3] hover:bg-[#f4fbff]"
                                    onClick={() => {
                                        setForm((prev) => ({
                                            ...prev,
                                            customerName: person.name || prev.customerName,
                                            mobile: person.mobile || prev.mobile,
                                            email: person.email || prev.email,
                                        }));
                                        loadCases(person.mobile).catch(() => {});
                                    }}
                                >
                                    <div className="font-semibold text-slate-800">{person.name}</div>
                                    <div className="text-xs text-slate-500">{person.mobile} · {person.designation || "-"}</div>
                                </button>
                            ))}
                        </div>
                    )}
                    {companyCases.length > 0 && <div className="text-sm text-slate-500">{companyCases.length} video case(s) for this company</div>}
                </div>
                )}
                <form onSubmit={submit} className={`${ui.card} grid gap-3`}>
                    <div className="grid md:grid-cols-2 gap-3">
                        <input name="customerName" value={form.customerName} onChange={onChange} placeholder="Customer name" className={ui.input} />
                        <input name="mobile" value={form.mobile} onChange={onChange} placeholder="Mobile" className={ui.input} />
                        <input name="email" value={form.email} onChange={onChange} placeholder="Mail ID" className={ui.input} />
                        <input name="companyName" value={form.companyName} onChange={onChange} placeholder="Company name" className={ui.input} />
                        <select name="productType" value={form.productType} onChange={onChange} className={ui.input}>
                            {PRODUCTS.map((item) => <option key={item}>{item}</option>)}
                        </select>
                        <input name="model" value={form.model} onChange={onChange} placeholder="Model" className={ui.input} />
                    </div>
                    <input name="problemSubject" value={form.problemSubject} onChange={onChange} placeholder="Problem subject" className={ui.input} />
                    <input type="file" accept="video/*" onChange={(e) => onFile(e, (url) => setForm((prev) => ({ ...prev, videoUrl: url })))} />
                    {uploading && <span className="text-sm text-slate-500">Uploading video...</span>}
                    {form.videoUrl && <a className="text-[#019ee3] text-sm" href={form.videoUrl} target="_blank" rel="noreferrer">View uploaded video</a>}
                    {settings?.videoChargesEnabled && <div className="rounded-xl bg-[#e8f7ff] text-[#019ee3] text-sm px-3 py-2">Payment charges: Rs.{settings.defaultVideoCharge}</div>}
                    {!settings?.videoChargesEnabled && <div className="rounded-xl bg-[#eef8d8] text-[#3f6b12] text-sm px-3 py-2">No charges applicable</div>}
                    <button className={ui.btn}>Submit video</button>
                </form>

                <div className="mt-5 grid gap-3">
                    {cases.map((item) => (
                        <div key={item._id} className={ui.card}>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="font-bold text-slate-800">{item.model} · {item.problemSubject}</div>
                                <Badge>{item.paymentStatus}</Badge>
                            </div>
                            <div className="text-sm text-slate-500 mt-1">Status: {item.status}</div>
                            <div className="flex gap-3 mt-2">
                                {item.videoUrl && <a className="text-[#019ee3] text-sm font-semibold" href={item.videoUrl} target="_blank" rel="noreferrer">Video link</a>}
                                <button type="button" className="text-[#019ee3] text-sm font-semibold" onClick={() => setEditing({ ...item })}>Edit option</button>
                            </div>
                            {item.paymentRequired && item.paymentStatus !== "Paid" && renderPayButtons(item, "video")}
                            {item.paymentRequired && item.paymentStatus !== "Paid" && (item.videoHdfcOrderId || item.remainingHdfcOrderId) && (
                                <button type="button" className={`${ui.btnSoft} mt-2`} onClick={() => confirmPay(item)}>Confirm online payment</button>
                            )}
                            {item.workCompleted === "No" && (
                                <div className="text-sm mt-3 rounded-xl bg-amber-50 text-amber-800 p-3">
                                    Moved to service enquiry. Engineer visit Rs.{item.engineerVisitCharge}. Service charge Rs.{item.serviceCharge}. Video payment deducted. Remaining charge Rs.{item.remainingCharge}
                                    {item.remainingPaymentStatus !== "Paid" && item.remainingCharge > 0 && renderPayButtons(item, "remaining")}
                                    {item.remainingPaymentStatus === "Paid" && <div>Remaining charge paid.</div>}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </div>
            {editing && (
                <div className={ui.modal}>
                    <div className={ui.modalCard}>
                        <h2 className="font-bold text-[#019ee3] text-lg">Edit video case</h2>
                        <select className={ui.input} value={editing.productType} onChange={(e) => setEditing((prev) => ({ ...prev, productType: e.target.value }))}>
                            {PRODUCTS.map((item) => <option key={item}>{item}</option>)}
                        </select>
                        <input className={ui.input} value={editing.model} onChange={(e) => setEditing((prev) => ({ ...prev, model: e.target.value }))} placeholder="Model" />
                        <input className={ui.input} value={editing.problemSubject} onChange={(e) => setEditing((prev) => ({ ...prev, problemSubject: e.target.value }))} placeholder="Problem subject" />
                        <input type="file" accept="video/*" onChange={(e) => onFile(e, (url) => setEditing((prev) => ({ ...prev, videoUrl: url })))} />
                        {editing.videoUrl && <a className="text-[#019ee3] text-sm" href={editing.videoUrl} target="_blank" rel="noreferrer">Current video</a>}
                        <div className="flex gap-2 justify-end">
                            <button className={ui.btnGhost} onClick={() => setEditing(null)}>Cancel</button>
                            <button className={ui.btn} onClick={saveEdit}>Save</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default VideoServicePage;
