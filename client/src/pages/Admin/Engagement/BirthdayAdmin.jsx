import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useAuth } from "../../../context/auth";
import { authHeaders } from "../../../utils/engagementApi";
import { AdminHero, Badge, EngagementPagination, clampPage, paginateItems, ui } from "../../../components/Engagement/engagementUi";

const BirthdayAdmin = () => {
    const { auth } = useAuth();
    const [settings, setSettings] = useState(null);
    const [people, setPeople] = useState([]);
    const [sends, setSends] = useState([]);
    const [channel, setChannel] = useState("WhatsApp");
    const [lastLink, setLastLink] = useState("");
    const [couponCode, setCouponCode] = useState("");
    const [peoplePage, setPeoplePage] = useState(1);
    const [peoplePageSize, setPeoplePageSize] = useState(10);
    const [sendsPage, setSendsPage] = useState(1);
    const [sendsPageSize, setSendsPageSize] = useState(10);

    const load = async () => {
        const { data } = await axios.get(`${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/birthdays`, authHeaders(auth.token));
        setSettings(data.settings);
        setPeople(data.people || []);
        setSends(data.sends || []);
        setPeoplePage((page) => clampPage(page, (data.people || []).length, peoplePageSize));
        setSendsPage((page) => clampPage(page, (data.sends || []).length, sendsPageSize));
    };

    useEffect(() => {
        if (auth?.token) load().catch(() => toast.error("Failed to load birthday list"));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [auth?.token]);

    const saveSettings = async () => {
        try {
            await axios.put(`${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/settings`, settings, authHeaders(auth.token));
            toast.success("Birthday settings saved");
            await load();
        } catch (error) {
            toast.error(error.response?.data?.message || "Save failed");
        }
    };

    const send = async (person) => {
        try {
            const { data } = await axios.post(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/birthdays/send`,
                { companyId: person.companyId, name: person.name, channel: person.channel || channel },
                authHeaders(auth.token)
            );
            setLastLink(data.result?.actionUrl || "");
            toast.success(`Birthday wish ${data.send?.status || "processed"}${data.result?.detail ? ` · ${data.result.detail}` : ""}`);
            if (data.result?.actionUrl) window.open(data.result.actionUrl, "_blank");
            await load();
        } catch (error) {
            toast.error(error.response?.data?.message || "Send failed");
        }
    };

    if (!settings) return <div className={ui.adminPage}>Loading...</div>;

    const pagedPeople = paginateItems(people, peoplePage, peoplePageSize);
    const pagedSends = paginateItems(sends, sendsPage, sendsPageSize);

    return (
        <div className={`${ui.adminPage} grid gap-4`}>
            <AdminHero title="Birthday Message Functionality" subtitle="P1–P5 levels, wish templates, coupons, and manual or auto send." />
            <div className={ui.tableWrap}>
                <table className="w-full text-sm">
                    <thead>
                        <tr className="bg-[#019ee3] text-white">
                            <th className={ui.th}>Code</th>
                            <th className={ui.th}>Designation</th>
                            <th className={ui.th}>Price</th>
                            <th className={ui.th}>Template</th>
                        </tr>
                    </thead>
                    <tbody>
                        {(settings.birthdayLevels || []).map((level, index) => (
                            <tr key={level.code} className="border-b border-[#e7f3f8]">
                                <td className={ui.td}>{level.code}</td>
                                <td className={ui.td}>
                                    <input className={ui.input} value={level.designation} onChange={(e) => {
                                        const birthdayLevels = [...settings.birthdayLevels];
                                        birthdayLevels[index] = { ...level, designation: e.target.value };
                                        setSettings((prev) => ({ ...prev, birthdayLevels }));
                                    }} />
                                </td>
                                <td className={ui.td}>
                                    <input type="number" className={`${ui.input} max-w-[110px]`} value={level.price} onChange={(e) => {
                                        const birthdayLevels = [...settings.birthdayLevels];
                                        birthdayLevels[index] = { ...level, price: Number(e.target.value) };
                                        setSettings((prev) => ({ ...prev, birthdayLevels }));
                                    }} />
                                </td>
                                <td className={ui.td}>
                                    <input type="number" className={`${ui.input} max-w-[90px]`} value={level.templateId} onChange={(e) => {
                                        const birthdayLevels = [...settings.birthdayLevels];
                                        birthdayLevels[index] = { ...level, templateId: Number(e.target.value) };
                                        setSettings((prev) => ({ ...prev, birthdayLevels }));
                                    }} />
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <div className={`${ui.card} grid gap-3`}>
                <div className="font-bold text-sm">Message content</div>
                <div className="flex gap-2 flex-wrap">
                    {["P1", "P2", "P3", "P4", "P5"].map((code) => {
                        const on = (settings.birthdayMessageLevels || []).includes(code);
                        return (
                            <button
                                key={code}
                                type="button"
                                className={on ? ui.chipOn : ui.chip}
                                onClick={() => {
                                    const current = settings.birthdayMessageLevels || [];
                                    setSettings((prev) => ({
                                        ...prev,
                                        birthdayMessageLevels: on ? current.filter((item) => item !== code) : [...current, code],
                                    }));
                                }}
                            >
                                {code}
                            </button>
                        );
                    })}
                </div>
                {(settings.birthdayTemplates || []).map((template, index) => (
                    <label key={template.id} className="grid gap-1 text-sm font-semibold text-slate-700">
                        Template {template.id}
                        <textarea
                            className={ui.input}
                            value={template.content}
                            onChange={(e) => {
                                const birthdayTemplates = [...settings.birthdayTemplates];
                                birthdayTemplates[index] = { ...template, content: e.target.value };
                                setSettings((prev) => ({ ...prev, birthdayTemplates }));
                            }}
                        />
                    </label>
                ))}
                <div className="font-bold text-sm">Birthday wish template</div>
                {(settings.birthdayWishTemplates || []).map((template, index) => (
                    <label key={template.code} className="grid gap-1 text-sm font-semibold text-slate-700">
                        {index + 1} · {template.code} · Happy Birthday - MSG content
                        <textarea
                            className={ui.input}
                            value={template.content}
                            onChange={(e) => {
                                const birthdayWishTemplates = [...settings.birthdayWishTemplates];
                                birthdayWishTemplates[index] = { ...template, content: e.target.value };
                                setSettings((prev) => ({ ...prev, birthdayWishTemplates }));
                            }}
                        />
                    </label>
                ))}
                <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={Boolean(settings.birthdayCouponEnabled)} onChange={(e) => setSettings((prev) => ({ ...prev, birthdayCouponEnabled: e.target.checked }))} />
                    Coupon code
                </label>
                <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={Boolean(settings.birthdayRandomCoupon)} onChange={(e) => setSettings((prev) => ({ ...prev, birthdayRandomCoupon: e.target.checked }))} />
                    Random coupon details
                </label>
                <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={Boolean(settings.birthdayAutoSend)} onChange={(e) => setSettings((prev) => ({ ...prev, birthdayAutoSend: e.target.checked }))} />
                    Auto send on birthday
                </label>
                <button className={`${ui.btn} w-fit`} onClick={saveSettings}>Save edit option</button>
            </div>
            <div className={ui.tableWrap}>
                <div className="flex justify-between p-4 gap-2 flex-wrap">
                    <div className="font-bold">Company List · {people.length}</div>
                    <select className={`${ui.input} max-w-[160px]`} value={channel} onChange={(e) => setChannel(e.target.value)}>
                        <option>WhatsApp</option>
                        <option>Mail</option>
                        <option>SMS</option>
                    </select>
                </div>
                <table className="w-full text-sm">
                    <thead>
                        <tr className="bg-[#019ee3] text-white">
                            {["Company", "Name", "Designation", "DOB", "Price", "Level", "Send"].map((h) => <th key={h} className={ui.th}>{h}</th>)}
                        </tr>
                    </thead>
                    <tbody>
                        {pagedPeople.map((person) => (
                            <tr key={`${person.companyId}-${person.name}-${person.mobile}`} className={`border-b border-[#e7f3f8] ${person.isToday ? "bg-amber-50" : ""}`}>
                                <td className={ui.td}>{person.companyName}</td>
                                <td className={ui.td}>{person.name}</td>
                                <td className={ui.td}>{person.designation}</td>
                                <td className={ui.td}>{person.dob || "-"}</td>
                                <td className={ui.td}>{person.price}</td>
                                <td className={ui.td}>{person.levelCode}</td>
                                <td className={`${ui.td} flex gap-2 flex-wrap`}>
                                    {(settings.birthdayMessageLevels || []).includes(person.levelCode) ? ["Mail", "SMS", "WhatsApp"].map((item) => (
                                        <button key={item} className="text-[#019ee3] font-semibold" onClick={() => { setChannel(item); send({ ...person, channel: item }); }}>{item}</button>
                                    )) : <span className="text-slate-400">Message off</span>}
                                </td>
                            </tr>
                        ))}
                        {people.length === 0 && (
                            <tr>
                                <td className={`${ui.td} text-slate-500`} colSpan={7}>No company contacts found.</td>
                            </tr>
                        )}
                    </tbody>
                </table>
                <EngagementPagination
                    page={peoplePage}
                    pageSize={peoplePageSize}
                    total={people.length}
                    onPageChange={setPeoplePage}
                    onPageSizeChange={(size) => {
                        setPeoplePageSize(size);
                        setPeoplePage(1);
                    }}
                />
                {lastLink && <a className="block p-4 text-[#019ee3] text-sm font-semibold" href={lastLink} target="_blank" rel="noreferrer">Open last send link</a>}
            </div>
            <div className={`${ui.card} text-sm`}>
                <div className="font-bold mb-2">Sent wishes · {sends.length}</div>
                {pagedSends.map((item) => (
                    <div key={item._id} className="border-b border-[#e7f3f8] py-2 flex flex-wrap items-center gap-2">
                        <span>{item.personName} · {item.channel} · {item.couponCode || "-"}</span>
                        <Badge>{item.status}</Badge>
                        <Badge>{item.couponUsed ? "Coupon used" : "Coupon open"}</Badge>
                    </div>
                ))}
                {sends.length === 0 && <div className="text-slate-500 py-2">No sent wishes yet.</div>}
                <EngagementPagination
                    page={sendsPage}
                    pageSize={sendsPageSize}
                    total={sends.length}
                    onPageChange={setSendsPage}
                    onPageSizeChange={(size) => {
                        setSendsPageSize(size);
                        setSendsPage(1);
                    }}
                />
                <div className="flex gap-2 mt-3 flex-wrap">
                    <input className={`${ui.input} max-w-xs`} placeholder="Redeem coupon code" value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} />
                    <button
                        className={ui.btn}
                        onClick={async () => {
                            try {
                                await axios.post(`${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/birthdays/coupon/redeem`, { couponCode }, authHeaders(auth.token));
                                toast.success("Coupon redeemed");
                                await load();
                            } catch (error) {
                                toast.error(error.response?.data?.message || "Redeem failed");
                            }
                        }}
                    >
                        Redeem
                    </button>
                </div>
            </div>
        </div>
    );
};

export default BirthdayAdmin;
