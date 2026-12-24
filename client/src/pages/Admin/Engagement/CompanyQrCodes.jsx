import { useEffect, useState } from "react";
import axios from "axios";
import { QRCodeCanvas } from "qrcode.react";
import { useAuth } from "../../../context/auth";
import { AdminHero, ui } from "../../../components/Engagement/engagementUi";

const CompanyQrCodes = () => {
    const { auth } = useAuth();
    const [companies, setCompanies] = useState([]);
    const [search, setSearch] = useState("");

    useEffect(() => {
        const load = async () => {
            const { data } = await axios.get(`${import.meta.env.VITE_SERVER_URL}/api/v1/company/all?limit=500&search=${encodeURIComponent(search)}`, {
                headers: { Authorization: auth?.token },
            });
            setCompanies(data.companies || []);
        };
        if (auth?.token) load().catch(() => {});
    }, [auth?.token, search]);

    const downloadQr = (id, name) => {
        const canvas = document.getElementById(`company-qr-${id}`);
        if (!canvas) return;
        const link = document.createElement("a");
        link.href = canvas.toDataURL("image/png");
        link.download = `${name || "company"}-qr.png`;
        link.click();
    };

    return (
        <div className={ui.adminPage}>
            <AdminHero title="Company-wise QR Code Generation" subtitle="Each company QR opens the customer complaint page." />
            <input className={`${ui.input} mb-4 max-w-md`} placeholder="Search company" value={search} onChange={(e) => setSearch(e.target.value)} />
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {companies.map((company) => {
                    const url = `${window.location.origin}/qr/${company._id}`;
                    return (
                        <div key={company._id} className={ui.card}>
                            <div className="font-bold text-slate-800 mb-3">{company.companyName}</div>
                            <div className="flex justify-center rounded-2xl bg-[#f4fbff] p-3">
                                <QRCodeCanvas id={`company-qr-${company._id}`} value={url} size={150} includeMargin />
                            </div>
                            <div className="text-xs break-all mt-3 text-slate-500">{url}</div>
                            <div className="flex flex-wrap gap-2 mt-3">
                                <button className={ui.btnGhost} onClick={() => navigator.clipboard.writeText(url)}>Copy URL</button>
                                <button className={ui.btnGhost} onClick={() => downloadQr(company._id, company.companyName)}>Download</button>
                                <button className={ui.btn} onClick={() => window.open(url, "_blank")}>Open</button>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default CompanyQrCodes;
