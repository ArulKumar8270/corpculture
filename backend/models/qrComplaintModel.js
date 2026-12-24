import mongoose from "mongoose";
import { softDeletePlugin } from "../plugins/softDeletePlugin.js";

const qrComplaintSchema = new mongoose.Schema(
    {
        companyId: { type: mongoose.Schema.Types.ObjectId, ref: "Company", default: null },
        companyName: { type: String, required: true, trim: true },
        customerKind: {
            type: String,
            enum: ["New", "Existing", "OneTime"],
            default: "New",
        },
        category: {
            type: String,
            enum: ["Printer & Toner", "Computer Service", "AC", "CCTV & Network"],
            required: true,
        },
        name: { type: String, required: true, trim: true },
        mobile: { type: String, required: true, trim: true },
        mailId: { type: String, required: true, trim: true },
        complaintBox: { type: String, default: "" },
        errorImageUrl: { type: String, default: "" },
        department: { type: String, default: "" },
        productDetails: { type: String, default: "" },
        otherAddOnBoxes: { type: String, default: "" },
        tokenPerson: { type: String, default: "" },
        callLoggedPerson: { type: String, default: "" },
        itReport: { type: String, default: "" },
        complaintStatus: {
            type: String,
            enum: ["Open", "In Progress", "Completed"],
            default: "Open",
        },
        modeOfService: {
            type: String,
            enum: ["Purchase", "IT", "Accounts", "Other", ""],
            default: "IT",
        },
        locationDetails: { type: String, default: "" },
        phone: { type: String, default: "" },
        sent: { type: Boolean, default: false },
        sentNote: { type: String, default: "" },
        sentAt: { type: Date, default: null },
        sentChannel: { type: String, default: "" },
        sentStatus: { type: String, default: "" },
        contactPerson: { type: String, default: "" },
        customerEdited: { type: Boolean, default: false },
        customerEditedAt: { type: Date, default: null },
    },
    { timestamps: true }
);

qrComplaintSchema.plugin(softDeletePlugin);
export default mongoose.model("QrComplaint", qrComplaintSchema);
