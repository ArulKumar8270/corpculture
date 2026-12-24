import mongoose from "mongoose";
import { softDeletePlugin } from "../plugins/softDeletePlugin.js";

const birthdaySendSchema = new mongoose.Schema(
    {
        companyId: { type: mongoose.Schema.Types.ObjectId, ref: "Company", required: true },
        companyName: { type: String, default: "" },
        personName: { type: String, required: true },
        mobile: { type: String, default: "" },
        email: { type: String, default: "" },
        designation: { type: String, default: "" },
        dob: { type: String, default: "" },
        levelCode: { type: String, default: "P5" },
        price: { type: Number, default: 0 },
        couponCode: { type: String, default: "" },
        message: { type: String, default: "" },
        channel: { type: String, enum: ["Mail", "SMS", "WhatsApp"], required: true },
        year: { type: Number, required: true },
        status: { type: String, default: "Sent" },
        sendResult: { type: String, default: "" },
        couponUsed: { type: Boolean, default: false },
        couponUsedAt: { type: Date, default: null },
        couponRedeemedBy: { type: String, default: "" },
    },
    { timestamps: true }
);

birthdaySendSchema.plugin(softDeletePlugin);
export default mongoose.model("BirthdaySend", birthdaySendSchema);
