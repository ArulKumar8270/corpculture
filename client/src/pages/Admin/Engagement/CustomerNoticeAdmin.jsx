import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useAuth } from "../../../context/auth";
import { authHeaders, uploadEngagementFile } from "../../../utils/engagementApi";
import { AdminHero, Badge, ui } from "../../../components/Engagement/engagementUi";

const blankTemplates = () => [1, 2, 3, 4, 5, 6].map((slot) => ({ slot, selected: false, imageUrl: "", videoUrl: "", message: "", date: "" }));

const CustomerNoticeAdmin = () => {
    const { auth } = useAuth();
    const [companies, setCompanies] = useState([]);
    const [notices, setNotices] = useState([]);
    const [form, setForm] = useState({
        channels: { whatsapp: true, mail: false, msg: false },
        audience: "All",
        customerIds: [],
        customerKeys: [],
        templates: blankTemplates(),
        sendMode: "Manual",
        sendChannel: "WhatsApp",
    });
    const [editingId, setEditingId] = useState("");
    const [sendResults, setSendResults] = useState([]);
    const [noticeAutoSend, setNoticeAutoSend] = useState(false);
    const [delivery, setDelivery] = useState({
        smtpHost: "",
        smtpPort: 587,
        smtpUser: "",
        smtpPass: "",
        smtpFrom: "",
        whatsappToken: "",
        whatsappPhoneNumberId: "",
        smsTemplateId: "",
    });

    const load = async () => {
        const [companyRes, noticeRes, settingsRes] = await Promise.all([
            axios.get(`${import.meta.env.VITE_SERVER_URL}/api/v1/company/all?limit=500`, authHeaders(auth.token)),
            axios.get(`${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/customer-notices`, authHeaders(auth.token)),
            axios.get(`${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/settings`, authHeaders(auth.token)),
        ]);
        setCompanies(companyRes.data.companies || []);
        setNotices(noticeRes.data.notices || []);
        setNoticeAutoSend(Boolean(settingsRes.data.settings?.noticeAutoSend));
        setDelivery((prev) => ({ ...prev, ...(settingsRes.data.settings?.deliverySettings || {}), smtpPass: "", whatsappToken: "" }));
    };

    useEffect(() => {
        if (auth?.token) load().catch(() => toast.error("Failed to load customer notices"));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [auth?.token]);

    const updateTemplate = (slot, patch) => {
        setForm((prev) => ({
            ...prev,
            templates: prev.templates.map((item) => (item.slot === slot ? { ...item, ...patch } : item)),
        }));
    };

    const upload = async (slot, field, file) => {
        if (!file) return;
        const url = await uploadEngagementFile(file, auth.token);
        updateTemplate(slot, { [field]: url });
    };

    const save = async () => {
        try {
            if (editingId) {
                await axios.put(`${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/customer-notices/${editingId}`, form, authHeaders(auth.token));
            } else {
                await axios.post(`${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/customer-notices`, form, authHeaders(auth.token));
            }
            toast.success("Notice saved");
            setEditingId("");
            setForm({ channels: { whatsapp: true, mail: false, msg: false }, audience: "All", customerIds: [], customerKeys: [], templates: blankTemplates(), sendMode: "Manual", sendChannel: "WhatsApp" });
            await load();
        } catch (error) {
            toast.error(error.response?.data?.message || "Save failed");
        }
    };

    const send = async (id) => {
        try {
            const { data } = await axios.post(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/customer-notices/${id}/send`,
                { sendChannel: form.sendChannel },
                authHeaders(auth.token)
            );
            setSendResults(data.results || []);
            const sentCount = (data.results || []).filter((item) => item.status === "Sent").length;
            toast.success(`${data.message}. Sent ${sentCount}/${(data.results || []).length}`);
            await load();
        } catch (error) {
            toast.error(error.response?.data?.message || "Send failed");
        }
    };

    return (
        <div className={`${ui.adminPage} grid gap-4`}>
            <AdminHero title="Add and Reminder · Customer Notice Board" subtitle="Type, audience, six templates, manual or automation send, and delivery settings." />
            <div className={ui.card}>
                <label className="flex items-center gap-2 text-sm font-semibold">
                    <input
                        type="checkbox"
                        checked={noticeAutoSend}
                        onChange={async (e) => {
                            const checked = e.target.checked;
                            setNoticeAutoSend(checked);
                            await axios.put(`${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/settings`, { noticeAutoSend: checked }, authHeaders(auth.token));
                        }}
                    />
                    Enable automation send
                </label>
            </div>
            <div className={`${ui.card} grid gap-2 md:grid-cols-2`}>
                <div className="font-bold md:col-span-2">Mail / WhatsApp / SMS delivery settings</div>
                {["smtpHost", "smtpPort", "smtpUser", "smtpPass", "smtpFrom", "whatsappPhoneNumberId", "whatsappToken", "smsTemplateId"].map((field) => (
                    <input
                        key={field}
                        className={ui.input}
                        type={field.toLowerCase().includes("pass") || field.toLowerCase().includes("token") ? "password" : "text"}
                        placeholder={field}
                        value={delivery[field] || ""}
                        onChange={(e) => setDelivery((prev) => ({ ...prev, [field]: e.target.value }))}
                    />
                ))}
                <button
                    className={`${ui.btn} w-fit`}
                    onClick={async () => {
                        await axios.put(`${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/settings`, { deliverySettings: delivery }, authHeaders(auth.token));
                        toast.success("Delivery settings saved");
                    }}
                >
                    Save delivery settings
                </button>
            </div>
            <div className={`${ui.card} grid gap-3`}>
                <div className="font-bold">Type</div>
                <div className="flex gap-2 flex-wrap">
                    {["whatsapp", "mail", "msg"].map((key) => (
                        <button
                            key={key}
                            type="button"
                            className={form.channels[key] ? ui.chipOn : ui.chip}
                            onClick={() => setForm((prev) => ({ ...prev, channels: { ...prev.channels, [key]: !prev.channels[key] } }))}
                        >
                            {key.toUpperCase()}
                        </button>
                    ))}
                </div>
                <div className="flex gap-2">
                    {["All", "Separate"].map((item) => (
                        <button key={item} type="button" className={form.audience === item ? ui.chipOn : ui.chip} onClick={() => setForm((prev) => ({ ...prev, audience: item }))}>{item}</button>
                    ))}
                </div>
                {form.audience === "Separate" && (
                    <div className="grid gap-1 max-h-56 overflow-auto rounded-2xl border border-[#d7eef8] bg-[#f4fbff] p-3">
                        <div className="text-sm font-bold mb-1">Customer Name</div>
                        {companies.flatMap((company) =>
                            (company.contactPersons || []).map((person) => {
                                const key = `${company._id}:${person.mobile}`;
                                const checked = (form.customerKeys || []).some((item) => `${item.companyId}:${item.mobile}` === key);
                                return (
                                    <label key={key} className="flex items-center gap-2 text-sm py-1">
                                        <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={(e) =>
                                                setForm((prev) => ({
                                                    ...prev,
                                                    customerIds: e.target.checked
                                                        ? [...new Set([...(prev.customerIds || []), company._id])]
                                                        : prev.customerIds,
                                                    customerKeys: e.target.checked
                                                        ? [...(prev.customerKeys || []), { companyId: company._id, mobile: person.mobile, name: person.name }]
                                                        : (prev.customerKeys || []).filter((item) => `${item.companyId}:${item.mobile}` !== key),
                                                }))
                                            }
                                        />
                                        {person.name} · {company.companyName} · {person.mobile}
                                    </label>
                                );
                            })
                        )}
                    </div>
                )}
                <div className={ui.tableWrap}>
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="bg-[#019ee3] text-white">
                                <th className={ui.th}>#</th>
                                <th className={ui.th}>Select</th>
                                <th className={ui.th}>Image</th>
                                <th className={ui.th}>Video</th>
                                <th className={ui.th}>MSG</th>
                                <th className={ui.th}>Date</th>
                            </tr>
                        </thead>
                        <tbody>
                            {form.templates.map((item) => (
                                <tr key={item.slot} className="border-b border-[#e7f3f8]">
                                    <td className={ui.td}>{item.slot}</td>
                                    <td className={ui.td}><input type="checkbox" checked={item.selected} onChange={(e) => updateTemplate(item.slot, { selected: e.target.checked })} /></td>
                                    <td className={ui.td}><input type="file" accept="image/*" onChange={(e) => upload(item.slot, "imageUrl", e.target.files?.[0])} /></td>
                                    <td className={ui.td}><input type="file" accept="video/*" onChange={(e) => upload(item.slot, "videoUrl", e.target.files?.[0])} /></td>
                                    <td className={ui.td}><input className={ui.input} value={item.message} onChange={(e) => updateTemplate(item.slot, { message: e.target.value })} /></td>
                                    <td className={ui.td}><input type="date" className={ui.input} value={item.date} onChange={(e) => updateTemplate(item.slot, { date: e.target.value })} /></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <div className="flex gap-2 flex-wrap items-center">
                    {["Manual", "Automation"].map((item) => (
                        <button key={item} type="button" className={form.sendMode === item ? ui.chipOn : ui.chip} onClick={() => setForm((prev) => ({ ...prev, sendMode: item }))}>{item} Send</button>
                    ))}
                    <select className={`${ui.input} max-w-[160px]`} value={form.sendChannel} onChange={(e) => setForm((prev) => ({ ...prev, sendChannel: e.target.value }))}>
                        <option>WhatsApp</option>
                        <option>Mail</option>
                        <option>MSG</option>
                    </select>
                </div>
                <button className={`${ui.btn} w-fit`} onClick={save}>{editingId ? "Update" : "Save"} Template</button>
            </div>
            <div className={ui.card}>
                <div className="font-bold mb-2">Saved notices</div>
                {notices.map((notice) => (
                    <div key={notice._id} className="border-b border-[#e7f3f8] py-3 flex justify-between gap-2 flex-wrap">
                        <div className="text-sm flex flex-wrap items-center gap-2">
                            <span>{notice.audience} · {notice.sendMode} · {notice.sendChannel || "-"}</span>
                            <Badge>{notice.lastSendResult || "Not sent"}</Badge>
                        </div>
                        <div className="flex gap-2">
                            <button className={ui.btnGhost} onClick={() => { setEditingId(notice._id); setForm({ ...notice, customerIds: notice.customerIds || [], customerKeys: notice.customerKeys || [], templates: notice.templates?.length ? notice.templates : blankTemplates() }); }}>Edit</button>
                            <button className={ui.btn} onClick={() => send(notice._id)}>Send</button>
                        </div>
                    </div>
                ))}
            </div>
            {sendResults.length > 0 && (
                <div className={`${ui.card} text-sm`}>
                    <div className="font-bold mb-2">Send results</div>
                    {sendResults.map((item, index) => (
                        <div key={`${item.mobile}-${index}`} className="flex justify-between gap-2 border-b border-[#e7f3f8] py-2">
                            <span className="flex items-center gap-2">{item.name} <Badge>{item.status}</Badge></span>
                            {item.actionUrl && <a className="text-[#019ee3] font-semibold" href={item.actionUrl} target="_blank" rel="noreferrer">Open</a>}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default CustomerNoticeAdmin;
