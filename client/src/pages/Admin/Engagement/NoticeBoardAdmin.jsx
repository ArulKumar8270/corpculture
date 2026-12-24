import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useAuth } from "../../../context/auth";
import { authHeaders, uploadEngagementFile } from "../../../utils/engagementApi";
import { AdminHero, ui } from "../../../components/Engagement/engagementUi";

const NoticeBoardAdmin = () => {
    const { auth } = useAuth();
    const [settings, setSettings] = useState(null);
    const [posts, setPosts] = useState([]);
    const [form, setForm] = useState({
        boardType: "Sales",
        groupId: "",
        groupName: "",
        bannerType: "Typing",
        text: "",
        imageUrl: "",
        videoUrl: "",
    });
    const [newGroup, setNewGroup] = useState({ boardType: "Sales", name: "" });

    const load = async () => {
        const [settingsRes, postsRes] = await Promise.all([
            axios.get(`${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/settings`, authHeaders(auth.token)),
            axios.get(`${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/notice-posts`, authHeaders(auth.token)),
        ]);
        setSettings(settingsRes.data.settings);
        setPosts(postsRes.data.posts || []);
    };

    useEffect(() => {
        if (auth?.token) load().catch(() => toast.error("Failed to load notice board"));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [auth?.token]);

    const saveSettings = async (patch) => {
        const { data } = await axios.put(`${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/settings`, patch, authHeaders(auth.token));
        setSettings(data.settings);
        toast.success("Menu setting saved");
    };

    const addGroup = async () => {
        if (!newGroup.name.trim()) return;
        const key = newGroup.boardType === "Sales" ? "salesGroups" : "serviceGroups";
        const groups = [...(settings[key] || []), { id: `${Date.now()}`, name: newGroup.name.trim(), visible: true }];
        await saveSettings({ [key]: groups });
        setNewGroup((prev) => ({ ...prev, name: "" }));
    };

    const groups = form.boardType === "Sales" ? settings?.salesGroups || [] : settings?.serviceGroups || [];

    const upload = async (e, field) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const url = await uploadEngagementFile(file, auth.token);
        setForm((prev) => ({ ...prev, [field]: url }));
    };

    const createPost = async () => {
        try {
            await axios.post(`${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/notice-posts`, form, authHeaders(auth.token));
            toast.success("Notice added");
            await load();
        } catch (error) {
            toast.error(error.response?.data?.message || "Failed to add notice");
        }
    };

    if (!settings) return <div className={ui.adminPage}>Loading...</div>;

    return (
        <div className={`${ui.adminPage} grid gap-4`}>
            <AdminHero title="Notice Board Functionality" subtitle="All / Separate menu, sales and service groups, and banner view." />
            <div className={ui.card}>
                <div className="font-bold mb-3">Menu Setting Option</div>
                <div className="flex gap-2">
                    {["All", "Separate"].map((type) => (
                        <button key={type} className={settings.noticeBoardType === type ? ui.chipOn : ui.chip} onClick={() => saveSettings({ noticeBoardType: type })}>{type}</button>
                    ))}
                </div>
            </div>
            <div className="grid md:grid-cols-2 gap-4">
                {["Sales", "Service"].map((boardType) => (
                    <div key={boardType} className={ui.card}>
                        <div className="font-bold mb-2">{boardType}</div>
                        {(boardType === "Sales" ? settings.salesGroups : settings.serviceGroups).map((group) => (
                            <label key={group.id} className="text-sm py-2 border-b border-[#e7f3f8] flex items-center justify-between gap-2">
                                <span>{group.name}</span>
                                <input
                                    type="checkbox"
                                    checked={group.visible !== false}
                                    onChange={() => {
                                        const key = boardType === "Sales" ? "salesGroups" : "serviceGroups";
                                        const groups = (settings[key] || []).map((item) => item.id === group.id ? { ...item, visible: item.visible === false } : item);
                                        saveSettings({ [key]: groups });
                                    }}
                                />
                            </label>
                        ))}
                    </div>
                ))}
            </div>
            <div className={`${ui.card} grid gap-2 sm:grid-cols-[160px_1fr_auto]`}>
                <select className={ui.input} value={newGroup.boardType} onChange={(e) => setNewGroup((prev) => ({ ...prev, boardType: e.target.value }))}>
                    <option>Sales</option>
                    <option>Service</option>
                </select>
                <input className={ui.input} placeholder="Add group" value={newGroup.name} onChange={(e) => setNewGroup((prev) => ({ ...prev, name: e.target.value }))} />
                <button className={ui.btn} onClick={addGroup}>Add Group</button>
            </div>
            <div className={`${ui.card} grid gap-2`}>
                <div className="font-bold">Banner View</div>
                <select className={ui.input} value={form.boardType} onChange={(e) => setForm((prev) => ({ ...prev, boardType: e.target.value, groupId: "", groupName: "" }))}>
                    <option>Sales</option>
                    <option>Service</option>
                </select>
                <select
                    className={ui.input}
                    value={form.groupId}
                    onChange={(e) => {
                        const group = groups.find((item) => item.id === e.target.value);
                        setForm((prev) => ({ ...prev, groupId: e.target.value, groupName: group?.name || "" }));
                    }}
                >
                    <option value="">Select group</option>
                    {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
                </select>
                <div className="flex gap-2">
                    {["Typing", "Image", "Video"].map((item) => (
                        <button key={item} className={form.bannerType === item ? ui.chipOn : ui.chip} onClick={() => setForm((prev) => ({ ...prev, bannerType: item }))}>{item}</button>
                    ))}
                </div>
                <textarea className={ui.input} placeholder="Typing / caption" value={form.text} onChange={(e) => setForm((prev) => ({ ...prev, text: e.target.value }))} />
                {form.bannerType === "Image" && <input type="file" accept="image/*" onChange={(e) => upload(e, "imageUrl")} />}
                {form.bannerType === "Video" && <input type="file" accept="video/*" onChange={(e) => upload(e, "videoUrl")} />}
                <button className={ui.btn} onClick={createPost}>Publish to Notice Board</button>
            </div>
            <div className={ui.card}>
                <div className="font-bold mb-2">Notice Board</div>
                {posts.map((post) => (
                    <div key={post._id} className="border-b border-[#e7f3f8] py-3 text-sm flex justify-between gap-2 flex-wrap">
                        <div>
                            <div className="font-semibold text-slate-800">{post.boardType} · {post.groupName} · {post.bannerType}</div>
                            <div className="text-slate-500">{post.text} · {post.visible === false ? "Hidden" : "Visible"}</div>
                        </div>
                        <div className="flex gap-2">
                            <button
                                className={ui.btnGhost}
                                onClick={async () => {
                                    await axios.put(`${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/notice-posts/${post._id}`, { visible: post.visible === false }, authHeaders(auth.token));
                                    await load();
                                }}
                            >
                                {post.visible === false ? "Show" : "Hide"}
                            </button>
                            <button
                                className="text-rose-600 font-semibold px-2"
                                onClick={async () => {
                                    await axios.delete(`${import.meta.env.VITE_SERVER_URL}/api/v1/engagement/notice-posts/${post._id}`, authHeaders(auth.token));
                                    toast.success("Notice deleted");
                                    await load();
                                }}
                            >
                                Delete
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default NoticeBoardAdmin;
