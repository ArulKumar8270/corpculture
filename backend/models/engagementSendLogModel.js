import mongoose from "mongoose";

const engagementSendLogSchema = new mongoose.Schema(
    {
        kind: { type: String, required: true },
        channel: { type: String, required: true },
        recipient: { type: String, default: "" },
        message: { type: String, default: "" },
        status: { type: String, default: "" },
        detail: { type: String, default: "" },
        refId: { type: String, default: "" },
    },
    { timestamps: true }
);

export default mongoose.model("EngagementSendLog", engagementSendLogSchema);
