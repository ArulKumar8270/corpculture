import mongoose from "mongoose";
import { softDeletePlugin } from "../plugins/softDeletePlugin.js";

const allowedEmployeeSchema = new mongoose.Schema({
    name: { type: String, trim: true, default: '' },
    mobile: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, default: '' },
    designation: { type: String, trim: true, default: '' },
    status: {
        type: String,
        enum: ['Pending', 'Approved', 'Rejected'],
        default: 'Pending',
    },
}, { _id: false });

const creditSchema = new mongoose.Schema({
    companyId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        required: true
    },
    amount: {
        type: Number,
        required: true,
        min: 0
    },
    /** When true on a Given credit, approved employees can place orders without a balance cap. */
    unlimitedCredit: {
        type: Boolean,
        default: false,
        index: true,
    },
    description: {
        type: String,
        trim: true
    },
    creditType: {
        type: String,
        enum: ['Given', 'Used', 'Adjusted'],
        default: 'Given'
    },
    /** Where this credit can be used. Product purchase uses Sales only. */
    creditCategory: {
        type: String,
        enum: ['Sales', 'Service', 'Rental'],
        default: 'Sales',
        index: true,
    },
    /** Company employees allowed to use this credit (Approve / Reject). Empty = all company members. */
    allowedEmployees: {
        type: [allowedEmployeeSchema],
        default: [],
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
}, { timestamps: true });

// Index for faster queries
creditSchema.index({ companyId: 1 });
creditSchema.index({ createdAt: -1 });


creditSchema.plugin(softDeletePlugin);
export default mongoose.model("Credit", creditSchema);
