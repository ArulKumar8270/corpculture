import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useAuth } from "../../../context/auth";
import { authHeaders, uploadEngagementFile } from "../../../utils/engagementApi";
import { AdminHero, Badge, EngagementPagination, clampPage, paginateItems, ui } from "../../../components/Engagement/engagementUi";

const VideoServiceAdmin = () => {
    const { auth } = useAuth();
    const isEngineer = Number(auth?.user?.role) === 3;
    const [settings, setSettings] = useState(null);
    const [cases, setCases] = useState([]);
    const [level, setLevel] = useState("");
    const [editing, setEditing] = useState(null);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    const load = async () => {
        const [settingsRes, casesRes] = await Promise.all([
            axios.get(`${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/settings`, authHeaders(auth.token)),
            axios.get(`${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/video/cases`, {
                ...authHeaders(auth.token),
                params: level ? { engineerLevel: level } : {},
            }),
        ]);
        setSettings(settingsRes.data.settings);
        setCases(casesRes.data.cases || []);
        setPage((current) => clampPage(current, (casesRes.data.cases || []).length, pageSize));
    };

    useEffect(() => {
        if (auth?.token) load().catch(() => toast.error("Failed to load video cases"));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [auth?.token, level]);

    const saveSettings = async (patch) => {
        const { data } = await axios.put(`${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/settings`, { ...settings, ...patch }, authHeaders(auth.token));
        setSettings(data.settings);
        toast.success("Video settings saved");
    };

    const updateCase = async (item, patch) => {
        try {
            await axios.put(`${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/video/cases/${item._id}`, patch, authHeaders(auth.token));
            toast.success("Updated");
            await load();
        } catch (error) {
            toast.error(error.response?.data?.message || "Update failed");
        }
    };

    const saveEdit = async () => {
        await updateCase(editing, editing);
        setEditing(null);
    };

    if (!settings) return <div className={ui.adminPage}>Loading...</div>;

    const pagedCases = paginateItems(cases, page, pageSize);

    return (
        <div className={`${ui.adminPage} grid gap-4`}>
            <AdminHero title="Video Functionality" subtitle="Upload on/off, charges, engineer levels, edit, and work completion." />
            {!isEngineer && (
                <div className={`${ui.card} grid gap-3 md:grid-cols-2`}>
                    <div className="font-bold md:col-span-2">Menu setting active option</div>
                    <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={Boolean(settings.videoUploadEnabled)} onChange={(e) => saveSettings({ videoUploadEnabled: e.target.checked })} />
                        Video upload on
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={Boolean(settings.videoChargesEnabled)} onChange={(e) => saveSettings({ videoChargesEnabled: e.target.checked })} />
                        Payment charges
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={Boolean(settings.videoCreditOptionEnabled)} onChange={(e) => saveSettings({ videoCreditOptionEnabled: e.target.checked })} />
                        Corpculture Credit option
                    </label>
                    <label className="text-sm grid gap-1">Video charge
                        <input type="number" className={ui.input} value={settings.defaultVideoCharge} onChange={(e) => setSettings((prev) => ({ ...prev, defaultVideoCharge: Number(e.target.value) }))} />
                    </label>
                    <label className="text-sm grid gap-1">Engineer visit charge
                        <input type="number" className={ui.input} value={settings.engineerVisitCharge} onChange={(e) => setSettings((prev) => ({ ...prev, engineerVisitCharge: Number(e.target.value) }))} />
                    </label>
                    <label className="text-sm grid gap-1">Service charge
                        <input type="number" className={ui.input} value={settings.serviceCharge} onChange={(e) => setSettings((prev) => ({ ...prev, serviceCharge: Number(e.target.value) }))} />
                    </label>
                    <button className={`${ui.btn} w-fit`} onClick={() => saveSettings({})}>Save charges</button>
                </div>
            )}
            <div className={ui.card}>
                <div className="font-bold mb-2">Engineer service level select option</div>
                <div className="flex gap-2">
                    {["", "L1", "L2", "L3", "L4"].map((item) => (
                        <button key={item || "all"} className={level === item ? ui.chipOn : ui.chip} onClick={() => { setLevel(item); setPage(1); }}>
                            {item || "All"}
                        </button>
                    ))}
                </div>
            </div>
            <div className="grid gap-3">
                <div className="text-sm text-slate-600 px-1">Video cases · {cases.length}</div>
                {pagedCases.map((item) => (
                    <div key={item._id} className={`${ui.card} grid gap-2`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="font-bold">{item.customerName} · {item.companyName || "No company"} · {item.productType}</div>
                            <Badge>{item.paymentStatus}</Badge>
                        </div>
                        <div className="text-sm text-slate-600">Model: {item.model} · Problem: {item.problemSubject}</div>
                        {item.videoUrl && <a className="text-[#019ee3] text-sm font-semibold" href={item.videoUrl} target="_blank" rel="noreferrer">Video link</a>}
                        <div className="text-sm">Payment: {item.paymentStatus} {item.paymentMethod} {item.chequeNumber ? `Cheque ${item.chequeNumber}` : ""} · Charge Rs.{item.videoCharge}</div>
                        <div className="text-sm">Work completion: {item.workCompleted || "-"} · Status: {item.status}</div>
                        {item.workCompleted === "No" && (
                            <div className="text-sm rounded-xl bg-amber-50 text-amber-800 p-3">Engineer visit Rs.{item.engineerVisitCharge}. Service charge Rs.{item.serviceCharge}. Deduct video payment. Remaining Rs.{item.remainingCharge}. Remaining payment: {item.remainingPaymentStatus}</div>
                        )}
                        <div className="flex flex-wrap gap-2">
                            {["L1", "L2", "L3", "L4"].map((lvl) => (
                                <button key={lvl} className={item.engineerLevel === lvl ? ui.chipOn : ui.chip} onClick={() => updateCase(item, { engineerLevel: lvl, engineerName: auth?.user?.name })}>{lvl}</button>
                            ))}
                            <button className={ui.btnGhost} onClick={() => setEditing({ ...item })}>Edit option</button>
                            <button className={ui.btnGhost} onClick={() => updateCase(item, { paymentRequired: !item.paymentRequired })}>
                                {item.paymentRequired ? "Set no charges" : "Set payment charges"}
                            </button>
                            <button className={ui.btnGhost} onClick={() => updateCase(item, { paymentStatus: "Paid" })}>Mark paid</button>
                            {item.remainingPaymentStatus === "Pending" && (
                                <button className={ui.btnGhost} onClick={() => updateCase(item, { remainingPaymentStatus: "Paid" })}>Mark remaining paid</button>
                            )}
                            <button className="bg-emerald-600 text-white rounded-xl px-3 py-2 text-sm font-semibold" onClick={() => updateCase(item, { workCompleted: "Yes" })}>Work completed Yes</button>
                            <button className="bg-amber-500 text-white rounded-xl px-3 py-2 text-sm font-semibold" onClick={() => updateCase(item, { workCompleted: "No" })}>Work completed No</button>
                        </div>
                    </div>
                ))}
                {cases.length === 0 && <div className={`${ui.card} text-slate-500`}>No video cases found.</div>}
                {cases.length > 0 && (
                    <div className={`${ui.card} p-0 overflow-hidden`}>
                        <EngagementPagination
                            page={page}
                            pageSize={pageSize}
                            total={cases.length}
                            onPageChange={setPage}
                            onPageSizeChange={(size) => {
                                setPageSize(size);
                                setPage(1);
                            }}
                        />
                    </div>
                )}
            </div>
            {editing && (
                <div className={ui.modal}>
                    <div className={ui.modalCard}>
                        <h2 className="font-bold text-[#019ee3] text-lg">Edit option</h2>
                        <input className={ui.input} value={editing.model || ""} onChange={(e) => setEditing((prev) => ({ ...prev, model: e.target.value }))} placeholder="Model" />
                        <input className={ui.input} value={editing.problemSubject || ""} onChange={(e) => setEditing((prev) => ({ ...prev, problemSubject: e.target.value }))} placeholder="Problem subject" />
                        <input className={ui.input} value={editing.videoUrl || ""} onChange={(e) => setEditing((prev) => ({ ...prev, videoUrl: e.target.value }))} placeholder="Video URL" />
                        <input type="file" accept="video/*" onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const url = await uploadEngagementFile(file, auth.token);
                            setEditing((prev) => ({ ...prev, videoUrl: url }));
                        }} />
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

export default VideoServiceAdmin;
