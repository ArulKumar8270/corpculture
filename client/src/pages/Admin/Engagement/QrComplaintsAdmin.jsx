import { useEffect, useState } from "react";
import axios from "axios";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import toast from "react-hot-toast";
import { useAuth } from "../../../context/auth";
import { authHeaders } from "../../../utils/engagementApi";
import { AdminHero, Badge, ui } from "../../../components/Engagement/engagementUi";

const emptyFilters = {
    fromDate: "",
    toDate: "",
    company: "",
    tokenPerson: "",
    mobile: "",
    complaintStatus: "",
    itReport: "",
    productDetails: "",
};

const MODES = ["Purchase", "IT", "Accounts", "Other"];

const QrComplaintsAdmin = () => {
    const { auth } = useAuth();
    const [filters, setFilters] = useState(emptyFilters);
    const [rows, setRows] = useState([]);
    const [editing, setEditing] = useState(null);
    const [sending, setSending] = useState(null);
    const [sheet, setSheet] = useState("corpculture");
    const [contacts, setContacts] = useState({
        Purchase: { name: "Purchase", phone: "", email: "" },
        IT: { name: "IT Department", phone: "", email: "" },
        Accounts: { name: "Accounts", phone: "", email: "" },
        Other: { name: "Other", phone: "", email: "" },
    });

    const load = async (nextFilters = filters) => {
        const { data } = await axios.get(`${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/qr/complaints`, {
            ...authHeaders(auth.token),
            params: nextFilters,
        });
        setRows(data.complaints || []);
    };

    const loadSettings = async () => {
        const { data } = await axios.get(`${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/settings`, authHeaders(auth.token));
        if (data.settings?.departmentContacts) setContacts(data.settings.departmentContacts);
    };

    useEffect(() => {
        if (auth?.token) {
            load().catch(() => toast.error("Failed to load complaints"));
            loadSettings().catch(() => {});
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [auth?.token]);

    const saveContacts = async () => {
        try {
            await axios.put(`${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/settings`, { departmentContacts: contacts }, authHeaders(auth.token));
            toast.success("Department contacts saved");
        } catch (error) {
            toast.error(error.response?.data?.message || "Save failed");
        }
    };

    const save = async () => {
        try {
            await axios.put(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/qr/complaints/${editing._id}`,
                editing,
                authHeaders(auth.token)
            );
            toast.success("Updated");
            setEditing(null);
            await load();
        } catch (error) {
            toast.error(error.response?.data?.message || "Update failed");
        }
    };

    const send = async () => {
        try {
            const { data } = await axios.post(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/qr/complaints/${sending._id}/send`,
                sending,
                authHeaders(auth.token)
            );
            toast.success(data.message);
            if (data.result?.actionUrl) window.open(data.result.actionUrl, "_blank");
            setSending(null);
            await load();
        } catch (error) {
            toast.error(error.response?.data?.message || "Send failed");
        }
    };

    const customerRows = rows.map((row) => ({
        Company: row.companyName,
        "Token Person": row.tokenPerson,
        Mobile: row.mobile,
        "Complaint Box": row.complaintBox,
        "Error Image View": row.errorImageUrl,
        "IT Report": row.itReport,
        "Mail ID": row.mailId,
        "Product Data": row.productDetails,
        "Call Logged Person": row.callLoggedPerson,
    }));

    const corpcultureRows = rows.map((row) => ({
        Company: row.companyName,
        "Token Person": row.tokenPerson,
        Mobile: row.mobile,
        "Complaint Box": row.complaintBox,
        "Error Image View": row.errorImageUrl,
        "IT Report": row.itReport,
        "Mail ID": row.mailId,
        "Product Data": row.productDetails,
        "Call Logged Person": row.callLoggedPerson,
        Status: row.complaintStatus,
        "Mode of Service": row.modeOfService,
        "Customer Edited": row.customerEdited ? "Yes" : "No",
        "Contact Person": row.contactPerson || row.name,
        Location: row.locationDetails,
        Department: row.department,
        Sent: row.sent ? row.sentStatus || "Yes" : "No",
    }));

    const exportExcel = (type) => {
        const data = type === "customer" ? customerRows : corpcultureRows;
        const ws = XLSX.utils.json_to_sheet(data);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, type === "customer" ? "Customer Excel" : "Corpculture Excel");
        saveAs(new Blob([XLSX.write(wb, { bookType: "xlsx", type: "array" })]), type === "customer" ? "customer-qr-complaints.xlsx" : "corpculture-qr-complaints.xlsx");
    };

    const tableRows = sheet === "customer" ? customerRows : corpcultureRows;

    return (
        <div className={ui.adminPage}>
            <AdminHero
                title="QR Complaint Excel Sheet"
                subtitle="Customer excel, Corpculture excel, filters, edit, and Mode of Service send."
                actions={(
                    <div className="flex gap-2">
                        <button className="bg-white/15 border border-white/40 rounded-xl px-3 py-2 text-sm font-semibold" onClick={() => exportExcel("customer")}>Customer Excel</button>
                        <button className="bg-white text-[#019ee3] rounded-xl px-3 py-2 text-sm font-semibold" onClick={() => exportExcel("corpculture")}>Corpculture Excel</button>
                    </div>
                )}
            />
            <div className={`${ui.card} grid gap-3 mb-4`}>
                <div className="font-bold">Department send contacts</div>
                <div className="grid gap-3 lg:grid-cols-2">
                    {MODES.map((mode) => (
                        <div key={mode} className="grid gap-2 rounded-xl bg-[#f4fbff] p-3">
                            <div className="text-sm font-semibold text-[#019ee3]">{mode}</div>
                            <input className={ui.input} placeholder={`${mode} phone`} value={contacts[mode]?.phone || ""} onChange={(e) => setContacts((prev) => ({ ...prev, [mode]: { ...prev[mode], phone: e.target.value } }))} />
                            <input className={ui.input} placeholder={`${mode} email`} value={contacts[mode]?.email || ""} onChange={(e) => setContacts((prev) => ({ ...prev, [mode]: { ...prev[mode], email: e.target.value } }))} />
                        </div>
                    ))}
                </div>
                <button className={`${ui.btn} w-fit`} onClick={saveContacts}>Save contacts</button>
            </div>
            <div className={`${ui.card} grid md:grid-cols-4 gap-3 mb-4`}>
                {Object.keys(emptyFilters).map((key) => (
                    key === "complaintStatus" ? (
                        <select key={key} className={ui.input} value={filters[key]} onChange={(e) => setFilters((prev) => ({ ...prev, [key]: e.target.value }))}>
                            <option value="">Status</option>
                            <option>Open</option>
                            <option>In Progress</option>
                            <option>Completed</option>
                        </select>
                    ) : (
                        <input
                            key={key}
                            type={key.includes("Date") ? "date" : "text"}
                            placeholder={key}
                            className={ui.input}
                            value={filters[key]}
                            onChange={(e) => setFilters((prev) => ({ ...prev, [key]: e.target.value }))}
                        />
                    )
                ))}
                <button className={ui.btn} onClick={() => load()}>Filter</button>
                <button className={ui.btnGhost} onClick={() => { setFilters(emptyFilters); load(emptyFilters); }}>Clear</button>
            </div>
            <div className="flex gap-2 mb-3">
                <button className={sheet === "customer" ? ui.chipOn : ui.chip} onClick={() => setSheet("customer")}>Customer Excel Sheet</button>
                <button className={sheet === "corpculture" ? ui.chipOn : ui.chip} onClick={() => setSheet("corpculture")}>Corpculture Excel Sheet</button>
            </div>
            <div className={ui.tableWrap}>
                <table className="w-full text-sm">
                    <thead>
                        <tr className="bg-[#019ee3] text-white">
                            {Object.keys(tableRows[0] || { Company: "", "Token Person": "", Mobile: "", "Complaint Box": "", "Error Image View": "", "IT Report": "", "Mail ID": "", "Product Data": "", "Call Logged Person": "" }).map((h) => (
                                <th key={h} className={ui.th}>{h}</th>
                            ))}
                            {sheet === "corpculture" && <th className={ui.th}>Edit</th>}
                            {sheet === "corpculture" && <th className={ui.th}>Send</th>}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row, index) => (
                            <tr key={row._id} className="border-b border-[#e7f3f8] hover:bg-[#f7fcff]">
                                {Object.entries(tableRows[index] || {}).map(([key, value]) => (
                                    <td key={`${row._id}-${key}`} className={ui.td}>
                                        {String(value || "").startsWith("http") ? <a className="text-[#019ee3] font-semibold" href={value} target="_blank" rel="noreferrer">View</a> : (key === "Status" || key === "Sent" ? <Badge>{value || "-"}</Badge> : (value || "-"))}
                                    </td>
                                ))}
                                {sheet === "corpculture" && <td className={ui.td}><button className="text-[#019ee3] font-semibold" onClick={() => setEditing({ ...row })}>Edit</button></td>}
                                {sheet === "corpculture" && (
                                    <td className={ui.td}>
                                        <button className="text-[#019ee3] font-semibold" onClick={() => setSending({
                                            ...row,
                                            modeOfService: row.modeOfService || "IT",
                                            contactPerson: row.contactPerson || row.name,
                                            sendChannel: "WhatsApp",
                                        })}>
                                            {row.sent ? "Sent" : "Send"}
                                        </button>
                                    </td>
                                )}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {editing && (
                <div className={ui.modal}>
                    <div className={ui.modalCard}>
                        <h2 className="font-bold text-[#019ee3] text-lg">Edit complaint</h2>
                        {["tokenPerson", "callLoggedPerson", "itReport", "complaintBox", "productDetails", "department", "locationDetails", "contactPerson", "phone", "mailId"].map((field) => (
                            <input key={field} className={ui.input} value={editing[field] || ""} onChange={(e) => setEditing((prev) => ({ ...prev, [field]: e.target.value }))} placeholder={field} />
                        ))}
                        <select className={ui.input} value={editing.complaintStatus || "Open"} onChange={(e) => setEditing((prev) => ({ ...prev, complaintStatus: e.target.value }))}>
                            <option>Open</option>
                            <option>In Progress</option>
                            <option>Completed</option>
                        </select>
                        <div className="flex gap-2 justify-end">
                            <button className={ui.btnGhost} onClick={() => setEditing(null)}>Cancel</button>
                            <button className={ui.btn} onClick={save}>Save</button>
                        </div>
                    </div>
                </div>
            )}
            {sending && (
                <div className={ui.modal}>
                    <div className={ui.modalCard}>
                        <h2 className="font-bold text-[#019ee3] text-lg">Mode of Service</h2>
                        <div className="flex gap-2 flex-wrap">
                            {MODES.map((mode) => (
                                <button key={mode} className={sending.modeOfService === mode ? ui.chipOn : ui.chip} onClick={() => setSending((prev) => ({ ...prev, modeOfService: mode }))}>{mode}</button>
                            ))}
                        </div>
                        {[
                            ["companyName", "Company Name"],
                            ["contactPerson", "Contact Person"],
                            ["locationDetails", "Location Details"],
                            ["department", "Department"],
                            ["phone", "Phone"],
                            ["complaintBox", "Complaint Box"],
                            ["mailId", "Email"],
                            ["tokenPerson", "Token Person"],
                        ].map(([field, label]) => (
                            <input key={field} className={ui.input} value={sending[field] || ""} onChange={(e) => setSending((prev) => ({ ...prev, [field]: e.target.value }))} placeholder={label} />
                        ))}
                        {sending.errorImageUrl && <a className="text-[#019ee3] text-sm" href={sending.errorImageUrl} target="_blank" rel="noreferrer">Error and complaint upload</a>}
                        <select className={ui.input} value={sending.sendChannel || "WhatsApp"} onChange={(e) => setSending((prev) => ({ ...prev, sendChannel: e.target.value }))}>
                            <option>WhatsApp</option>
                            <option>Mail</option>
                            <option>SMS</option>
                        </select>
                        <div className="flex gap-2 justify-end">
                            <button className={ui.btnGhost} onClick={() => setSending(null)}>Cancel</button>
                            <button className={ui.btn} onClick={send}>Send option</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default QrComplaintsAdmin;
