import mongoose from "mongoose";

const creditOtpSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        phone: {
            type: String,
            required: true,
            trim: true,
        },
        otpHash: {
            type: String,
            required: true,
        },
        expiresAt: {
            type: Date,
            required: true,
            index: true,
        },
        attempts: {
            type: Number,
            default: 0,
        },
        verified: {
            type: Boolean,
            default: false,
        },
        verifyToken: {
            type: String,
            default: "",
            index: true,
        },
        consumed: {
            type: Boolean,
            default: false,
        },
        smsMessageId: {
            type: String,
            default: "",
        },
        companyId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Company",
            required: false,
        },
        recipientName: {
            type: String,
            default: "",
            trim: true,
        },
    },
    { timestamps: true }
);

creditOtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("CreditOtp", creditOtpSchema);
