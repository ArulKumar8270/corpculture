import { useState } from "react";
import toast from "react-hot-toast";
import { engagementApi, uploadEngagementFile } from "../../utils/engagementApi";
import SeoData from "../../SEO/SeoData";
import { useAuth } from "../../context/auth";
import { Badge, EngagementHero, ui } from "../../components/Engagement/engagementUi";

const fieldLabels = {
    name: "Name",
    mailId: "Mail ID",
    department: "Department",
    productDetails: "Product Details",
    complaintBox: "Complaint Box",
    otherAddOnBoxes: "Other Add On Boxes",
};

const QrComplaintEditPage = () => {
    const { auth } = useAuth();
    const [mobile, setMobile] = useState("");
    const [rows, setRows] = useState([]);
    const [editing, setEditing] = useState(null);
    const [uploading, setUploading] = useState(false);

    const load = async () => {
        try {
            const { data } = await engagementApi.customerQrComplaints({ mobile }, auth?.token);
            setRows(data.complaints || []);
            if (!(data.complaints || []).length) toast.error("No complaints found for this mobile");
        } catch (error) {
            toast.error(error.response?.data?.message || "Unable to load complaints");
        }
    };

    const onFile = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            setUploading(true);
            const url = await uploadEngagementFile(file);
            setEditing((prev) => ({ ...prev, errorImageUrl: url }));
            toast.success("File uploaded");
        } catch {
            toast.error("Upload failed");
        } finally {
            setUploading(false);
        }
    };

    const save = async () => {
        try {
            await engagementApi.editQrComplaint(editing._id, { ...editing, mobile }, auth?.token);
            toast.success("Complaint updated. Changes will show on Corpculture excel sheet.");
            setEditing(null);
            await load();
        } catch (error) {
            toast.error(error.response?.data?.message || "Update failed");
        }
    };

    return (
        <div className={ui.page}>
            <SeoData title="Edit QR Complaint" />
            <div className={ui.wrap}>
                <EngagementHero eyebrow="Customer excel" title="Customer Edit Option" subtitle="Enter the mobile number used on the complaint. Edited details appear on the Corpculture excel sheet." />
                <div className={`${ui.card} flex flex-col sm:flex-row gap-2 mb-4`}>
                    <input className={ui.input} placeholder="Mobile number" value={mobile} onChange={(e) => setMobile(e.target.value)} />
                    <button className={ui.btn} onClick={load}>Find</button>
                </div>
                <div className="grid gap-3">
                    {rows.map((row) => (
                        <div key={row._id} className={ui.card}>
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                <div className="font-bold text-slate-800">{row.companyName} · {row.category}</div>
                                <Badge>{row.complaintStatus}{row.customerEdited ? " · Edited" : ""}</Badge>
                            </div>
                            <div className="grid sm:grid-cols-2 gap-1 text-sm text-slate-600">
                                <div>Token Person: {row.tokenPerson || "-"}</div>
                                <div>Mobile: {row.mobile}</div>
                                <div className="sm:col-span-2">Complaint Box: {row.complaintBox}</div>
                                <div>Error Image: {row.errorImageUrl ? "Uploaded" : "-"}</div>
                                <div>IT Report: {row.itReport || "-"}</div>
                                <div>Mail ID: {row.mailId}</div>
                                <div>Product Data: {row.productDetails || "-"}</div>
                                <div>Call Logged Person: {row.callLoggedPerson || row.name}</div>
                            </div>
                            <button className={`${ui.btnGhost} mt-3`} onClick={() => setEditing({ ...row })}>Edit</button>
                        </div>
                    ))}
                </div>
            </div>
            {editing && (
                <div className={ui.modal}>
                    <div className={ui.modalCard}>
                        <h2 className="font-bold text-[#019ee3] text-lg">Edit complaint</h2>
                        {Object.keys(fieldLabels).map((field) => (
                            <input key={field} className={ui.input} value={editing[field] || ""} onChange={(e) => setEditing((prev) => ({ ...prev, [field]: e.target.value }))} placeholder={fieldLabels[field]} />
                        ))}
                        <input type="file" accept="image/*,video/*" onChange={onFile} />
                        {uploading && <span className="text-xs text-slate-500">Uploading...</span>}
                        {editing.errorImageUrl && <a className="text-xs text-[#019ee3]" href={editing.errorImageUrl} target="_blank" rel="noreferrer">View upload</a>}
                        <div className="flex gap-2 justify-end">
                            <button className={ui.btnGhost} onClick={() => setEditing(null)}>Cancel</button>
                            <button className={ui.btn} onClick={save}>Save</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default QrComplaintEditPage;
