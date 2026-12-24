import { useNavigate } from "react-router-dom";
import QrCode2Icon from "@mui/icons-material/QrCode2";
import EditNoteIcon from "@mui/icons-material/EditNote";
import VideocamIcon from "@mui/icons-material/Videocam";
import CampaignIcon from "@mui/icons-material/Campaign";
import CardGiftcardIcon from "@mui/icons-material/CardGiftcard";
import { EngagementHero, ui } from "../../components/Engagement/engagementUi";

const actions = [
    { title: "Create Complaint", text: "New, existing, or one-time customer complaint", path: "/qr/complaint", icon: QrCode2Icon, primary: true },
    { title: "Edit Complaint", text: "Update a complaint with the logged mobile number", path: "/qr/edit", icon: EditNoteIcon },
    { title: "Video Service", text: "Upload a product video and complete payment", path: "/video-service", icon: VideocamIcon },
    { title: "Notice Board", text: "Sales and service notices for your company", path: "/notice-board", icon: CampaignIcon },
    { title: "Birthday Coupon", text: "Check or redeem a birthday coupon", path: "/birthday-coupon", icon: CardGiftcardIcon },
];

const QrEntryPage = () => {
    const navigate = useNavigate();

    return (
        <div className={ui.page}>
            <div className="max-w-3xl mx-auto">
                <EngagementHero
                    eyebrow="Customer QR"
                    title="Corpculture QR"
                    subtitle="Scan a company QR or choose a service below."
                />
                <div className="grid gap-3">
                    {actions.map((item) => {
                        const Icon = item.icon;
                        return (
                            <button
                                key={item.path}
                                className={`${ui.card} text-left flex items-center gap-4 hover:-translate-y-0.5 transition`}
                                onClick={() => navigate(item.path)}
                            >
                                <div className={`h-12 w-12 rounded-2xl flex items-center justify-center ${item.primary ? "bg-[#019ee3] text-white" : "bg-[#e8f7ff] text-[#019ee3]"}`}>
                                    <Icon />
                                </div>
                                <div>
                                    <div className="font-bold text-slate-800">{item.title}</div>
                                    <div className="text-sm text-slate-500">{item.text}</div>
                                </div>
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};

export default QrEntryPage;
