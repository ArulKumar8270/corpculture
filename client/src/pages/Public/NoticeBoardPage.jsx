import { useEffect, useState } from "react";
import { engagementApi } from "../../utils/engagementApi";
import SeoData from "../../SEO/SeoData";
import { EngagementHero, ui } from "../../components/Engagement/engagementUi";

const NoticeBoardPage = () => {
    const [settings, setSettings] = useState(null);
    const [posts, setPosts] = useState([]);
    const [boardType, setBoardType] = useState("Sales");
    const [groupId, setGroupId] = useState("");

    useEffect(() => {
        const load = async () => {
            const params = settings?.noticeBoardType === "Separate" ? { boardType, groupId: groupId || undefined } : {};
            const { data } = await engagementApi.noticeBoard(params);
            setSettings(data.settings);
            setPosts(data.posts || []);
        };
        load().catch(() => {});
    }, [boardType, groupId, settings?.noticeBoardType]);

    const groups = boardType === "Sales" ? settings?.salesGroups || [] : settings?.serviceGroups || [];

    return (
        <div className={ui.page}>
            <SeoData title="Notice Board" />
            <div className={ui.wrap}>
                <EngagementHero eyebrow="Company notices" title="Notice Board" subtitle="Latest sales and service banners from Corpculture." />
                {settings?.noticeBoardType === "Separate" && (
                    <div className={`${ui.card} mb-4 grid gap-3 md:grid-cols-2`}>
                        <select className={ui.input} value={boardType} onChange={(e) => { setBoardType(e.target.value); setGroupId(""); }}>
                            <option value="Sales">Sales</option>
                            <option value="Service">Service</option>
                        </select>
                        <select className={ui.input} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                            <option value="">All groups</option>
                            {groups.filter((g) => g.visible !== false).map((group) => (
                                <option key={group.id} value={group.id}>{group.name}</option>
                            ))}
                        </select>
                    </div>
                )}
                <div className="grid gap-4">
                    {posts.length === 0 && <div className={`${ui.card} text-slate-500`}>No notices yet.</div>}
                    {posts.map((post) => (
                        <div key={post._id} className={ui.card}>
                            <div className="flex flex-wrap gap-2 mb-3 text-xs">
                                <span className="rounded-full bg-[#e8f7ff] text-[#019ee3] px-2 py-1 font-semibold">{post.boardType}</span>
                                <span className="rounded-full bg-[#eef8d8] text-[#3f6b12] px-2 py-1 font-semibold">{post.groupName}</span>
                                <span className="rounded-full bg-slate-100 text-slate-600 px-2 py-1">{post.bannerType}</span>
                            </div>
                            {post.bannerType === "Typing" && <p className="text-lg font-bold text-slate-800">{post.text}</p>}
                            {post.bannerType === "Image" && post.imageUrl && <img src={post.imageUrl} alt={post.text || post.groupName} className="w-full rounded-xl" />}
                            {post.bannerType === "Video" && post.videoUrl && <video src={post.videoUrl} controls className="w-full rounded-xl" />}
                            {post.text && post.bannerType !== "Typing" && <p className="mt-3 text-slate-600">{post.text}</p>}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default NoticeBoardPage;
