import mongoose from "mongoose";

const orderSchema = new mongoose.Schema({
    paymentId: {
        type: String,
        required: true,
    },
    products: [
        {
            name: {
                type: String,
            },
            image: {
                type: String,
            },
            brandName: {
                type: String,
            },
            price: {
                type: Number,
            },
            discountPrice: {
                type: Number,
            },
            quantity: {
                type: Number,
                default: 1,
            },
            sendInvoice: {
                type: Boolean,
                default: false,
            },
            isInstalation: {
                type: Boolean,
                default: false,
            },
            installationCost: {
                type: Number,
                default: 0,
            },
            deliveryCharge: {
                type: Number,
                default: 0,
            },
            gstPercentage: {
                type: Number,
                default: 0,
            },
            gstAmount: {
                type: Number,
                default: 0,
            },
            productId: {
                type: String,
                required: true,
            },
            seller: {
                type: mongoose.Schema.ObjectId,
                ref: "User",
            },
        },
    ],

    buyer: {
        type: mongoose.Schema.ObjectId,
        ref: "User",
        required: true,
    },
    /** Reference number provided by customer at checkout */
    orderReferenceNo: {
        type: String,
        required: [true, "Order reference number is required"],
        trim: true,
    },
    shippingInfo: {
        address: {
            type: String,
            required: true,
        },
        city: {
            type: String,
            required: true,
        },
        state: {
            type: String,
            required: true,
        },
        country: {
            type: String,
            required: true,
        },
        pincode: {
            type: Number,
            required: true,
        },
        phoneNo: {
            type: Number,
            required: true,
        },
        landmark: {
            type: String,
        },
        billingAddress: {
            type: String,
        },
        deliveryAddress: {
            type: String,
        },
    },
    orderStatus: {
        type: String,
        default: "Processing",
    },
    employeeId: {
        type: mongoose.Schema.ObjectId,
        ref: "Employee",
    },
    amount: {
        type: Number,
        default: 0,
    },
    paymentMethod: {
        type: String,
        enum: ["cash", "credit", "online"],
        default: "cash",
    },
    paymentStatus: {
        type: String,
        enum: ["Paid", "Unpaid", "Failed", "Pending"],
        default: "Unpaid",
    },
    hdfcOrderId: {
        type: String,
        trim: true,
    },
    companyId: {
        type: mongoose.Schema.ObjectId,
        ref: "Company",
    },
    quotationSendTo: {
        type: [String],
        default: [],
    },
    quotationId: {
        type: mongoose.Schema.ObjectId,
        ref: "SalesInvoice",
    },
    deliveredAt: Date,
    shippedAt: Date,
    createdAt: {
        type: Date,
        default: Date.now,
    },
});

export default mongoose.model("Orders", orderSchema);
