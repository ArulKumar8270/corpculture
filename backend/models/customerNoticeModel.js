import mongoose from "mongoose";
import { softDeletePlugin } from "../plugins/softDeletePlugin.js";

const templateSchema = new mongoose.Schema(
    {
        slot: { type: Number, required: true },
        selected: { type: Boolean, default: false },
        imageUrl: { type: String, default: "" },
        videoUrl: { type: String, default: "" },
        message: { type: String, default: "" },
        date: { type: String, default: "" },
    },
    { _id: false }
);

const customerNoticeSchema = new mongoose.Schema(
    {
        channels: {
            whatsapp: { type: Boolean, default: false },
            mail: { type: Boolean, default: false },
            msg: { type: Boolean, default: false },
        },
        audience: { type: String, enum: ["All", "Separate"], default: "All" },
        customerIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Company" }],
        customerKeys: [
            {
                companyId: { type: String, default: "" },
                mobile: { type: String, default: "" },
                name: { type: String, default: "" },
            },
        ],
        templates: { type: [templateSchema], default: [] },
        sendMode: { type: String, enum: ["Manual", "Automation"], default: "Manual" },
        sendChannel: { type: String, enum: ["WhatsApp", "Mail", "MSG", ""], default: "" },
        lastSentAt: { type: Date, default: null },
        lastSendResult: { type: String, default: "" },
    },
    { timestamps: true }
);

customerNoticeSchema.plugin(softDeletePlugin);
export default mongoose.model("CustomerNotice", customerNoticeSchema);
