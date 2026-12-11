import mongoose from "mongoose";
import { softDeletePlugin } from "../plugins/softDeletePlugin.js";

const salesInvoiceSchema = new mongoose.Schema({
    invoiceType: {
        type: String,
        required: true,
    },
    orderId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Orders",
    },
    invoiceNumber: {
        type: String,
        trim: true,
    },
    receiptNumber: {
        type: Number,
        unique: true,
        sparse: true,
        min: 1,
    },
    companyId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Company",
        required: true,
    },
    products: [
        {
            productId: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Product",
                required: true,
            },
            productName: {
                type: String,
                required: true,
                trim: true,
            },
            quantity: {
                type: Number,
                required: true,
                min: 1,
            },
            rate: {
                type: Number,
                required: true,
                min: 0,
            },
            totalAmount: {
                type: Number,
                required: true,
                min: 0,
            },
            hsn: {
                type: String,
                trim: true,
            },
            gstPercentage: {
                type: Number,
                min: 0,
            },
        },
    ],
    modeOfPayment: {
        type: String,
        required: true,
        trim: true,
    },
    pendingAmount: {
        type: Number,
        trim: true,
    },
    tdsAmount: {
        type: Number,
        trim: true,
    },
    paymentAmountType: {
        type: String,
        trim: true,
    },
    bankName: {
        type: String,
        trim: true,
    },
    transactionDetails: {
        type: String,
        trim: true,
    },
    chequeDate: {
        type: Date,
    },
    transferDate: {
        type: Date,
    },
    companyNamePayment: {
        type: String,
        trim: true,
    },
    paymentContactEmail: {
        type: String,
        trim: true,
    },
    paymentContactEmails: {
        type: [String],
        default: [],
    },
    otherPaymentMode: {
        type: String,
        trim: true,
    },
    paymentAmount: {
        type: String,
        trim: true,
    },
    deliveryAddress: {
        type: String,
        required: true,
        trim: true,
    },
    reference: {
        type: String,
        trim: true,
    },
    description: {
        type: String,
        trim: true,
    },
    subtotal: {
        type: Number,
        required: true,
        min: 0,
    },
    tax: {
        type: Number,
        default: 0,
        min: 0,
    },
    grandTotal: {
        type: Number,
        required: true,
        min: 0,
    },
    status: {
        type: String,
        enum: ["draft", "Cancelled", "Pending", "Progress", "Completed", "InvoiceSent", "Paid", "Unpaid"],
        default: "Unpaid",
    },
    sendTo: [{
        type: String,
        trim: true,
    }],
    invoiceDate: {
        type: Date,
        default: Date.now,
    },
    quotationDate: {
        type: Date,
    },
    movedToInvoiceDate: {
        type: Date,
    },
    invoiceLink: {
        type: [String],
        trim: true,
    },
    signedInvoiceLink: {
        type: [String],
        trim: true,
        default: [],
    },
    invoiceSendStatus: {
        type: String,
        enum: ["NotSent", "Sent"],
        default: "NotSent",
    },
    invoiceSentAt: {
        type: Date,
    },
    assignedTo: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        trim: true,
    },
}, { timestamps: true });

salesInvoiceSchema.plugin(softDeletePlugin);
export default mongoose.model("SalesInvoice", salesInvoiceSchema);