import mongoose from "mongoose";
import { softDeletePlugin } from "../plugins/softDeletePlugin.js";

const companyRequestSchema = new mongoose.Schema(
    {
        requestType: {
            type: String,
            enum: ["exit", "company_change"],
            required: true,
        },
        status: {
            type: String,
            enum: ["Pending", "Approved", "Rejected", "Completed"],
            default: "Pending",
        },
        comment: {
            type: String,
            trim: true,
            default: "",
        },
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        userDetails: {
            name: { type: String, default: "" },
            email: { type: String, default: "" },
            phone: { type: String, default: "" },
            role: { type: Number },
        },
        companyId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Company",
            required: true,
        },
        companyDetails: {
            type: Object,
            default: {},
        },
        requestedChanges: {
            type: Object,
            default: {},
        },
        contactStatus: {
            type: String,
            default: "",
        },
        reviewedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
        reviewedAt: {
            type: Date,
            default: null,
        },
        adminNote: {
            type: String,
            trim: true,
            default: "",
        },
    },
    { timestamps: true }
);

companyRequestSchema.plugin(softDeletePlugin);

export default mongoose.model("CompanyRequest", companyRequestSchema);
