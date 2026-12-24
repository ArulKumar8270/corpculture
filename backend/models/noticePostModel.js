import mongoose from "mongoose";
import { softDeletePlugin } from "../plugins/softDeletePlugin.js";

const noticePostSchema = new mongoose.Schema(
    {
        boardType: { type: String, enum: ["Sales", "Service"], required: true },
        groupId: { type: String, required: true, trim: true },
        groupName: { type: String, required: true, trim: true },
        bannerType: { type: String, enum: ["Typing", "Image", "Video"], default: "Typing" },
        text: { type: String, default: "" },
        imageUrl: { type: String, default: "" },
        videoUrl: { type: String, default: "" },
        visible: { type: Boolean, default: true },
        order: { type: Number, default: 0 },
    },
    { timestamps: true }
);

noticePostSchema.plugin(softDeletePlugin);
export default mongoose.model("NoticePost", noticePostSchema);
