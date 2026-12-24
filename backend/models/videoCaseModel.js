import mongoose from "mongoose";
import { softDeletePlugin } from "../plugins/softDeletePlugin.js";

const videoCaseSchema = new mongoose.Schema(
    {
        companyId: { type: mongoose.Schema.Types.ObjectId, ref: "Company", default: null },
        companyName: { type: String, default: "" },
        customerName: { type: String, required: true, trim: true },
        mobile: { type: String, required: true, trim: true },
        email: { type: String, default: "" },
        productType: {
            type: String,
            enum: ["AC", "Printer", "Computer", "Projector", "CCTV Camera"],
            required: true,
        },
        model: { type: String, required: true, trim: true },
        problemSubject: { type: String, required: true, trim: true },
        videoUrl: { type: String, default: "" },
        paymentRequired: { type: Boolean, default: true },
        videoCharge: { type: Number, default: 0 },
        paymentStatus: {
            type: String,
            enum: ["Not Required", "Pending", "Paid"],
            default: "Pending",
        },
        paymentMethod: {
            type: String,
            enum: ["", "UPI or QR", "Netbanking", "Cheque", "Debit or Credit Cards", "Corpculture Credit"],
            default: "",
        },
        chequeNumber: { type: String, default: "" },
        hdfcCustomerId: { type: String, default: "" },
        videoHdfcOrderId: { type: String, default: "" },
        remainingHdfcOrderId: { type: String, default: "" },
        paymentUrl: { type: String, default: "" },
        creditUsed: { type: Number, default: 0 },
        remainingPaymentStatus: {
            type: String,
            enum: ["Not Required", "Pending", "Paid"],
            default: "Pending",
        },
        remainingPaymentMethod: { type: String, default: "" },
        remainingChequeNumber: { type: String, default: "" },
        customerEdited: { type: Boolean, default: false },
        workCompleted: { type: String, enum: ["", "Yes", "No"], default: "" },
        movedToServiceEnquiry: { type: Boolean, default: false },
        serviceEnquiryId: { type: mongoose.Schema.Types.ObjectId, ref: "Service", default: null },
        engineerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        engineerName: { type: String, default: "" },
        engineerLevel: { type: String, enum: ["", "L1", "L2", "L3", "L4"], default: "" },
        engineerVisitCharge: { type: Number, default: 500 },
        serviceCharge: { type: Number, default: 500 },
        remainingCharge: { type: Number, default: 0 },
        status: {
            type: String,
            enum: ["Uploaded", "In Review", "Completed", "Service Enquiry"],
            default: "Uploaded",
        },
    },
    { timestamps: true }
);

videoCaseSchema.plugin(softDeletePlugin);
export default mongoose.model("VideoCase", videoCaseSchema);
