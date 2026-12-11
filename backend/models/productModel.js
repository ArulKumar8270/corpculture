import mongoose from "mongoose";
import { softDeletePlugin } from "../plugins/softDeletePlugin.js";

const productSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, "Please enter product name"],
        trim: true,
    },
    description: {
        type: String,
        required: [true, "Please enter product description"],
    },
    installationCost : {
        type: Number,
    },
    deliveryCharge : {
        type: Number,
    },
    weight: {
        type: Number,
        default: 0,
    },
    length: {
        type: Number,
        default: 0,
    },
    width: {
        type: Number,
        default: 0,
    },
    height: {
        type: Number,
        default: 0,
    },
    highlights: [
        {
            type: String,
        },
    ],
    specifications: [
        {
            title: {
                type: String,
            },
            description: {
                type: String,
            },
        },
    ],
    // commission: [
    //     {
    //         from: {
    //             type: String,
    //             required: true,
    //         },
    //         to: {
    //             type: String,
    //             required: true,
    //         },
    //         commission: {
    //             type: String,
    //             required: true,
    //         },
    //     },
    // ],
    priceRange: [
        {
            companyId: {
                type: String,
                default: "default",
                trim: true,
            },
            companyName: {
                type: String,
                default: "Default",
                trim: true,
            },
            isDefault: {
                type: Boolean,
                default: true,
            },
            from: {
                type: String,
            },
            to: {
                type: String,
            },
            price: {
                type: String,
            },
            commission: {
                type: String,
            },
        },
    ],
    price: {
        type: Number,
        required: [true, "Please enter product price"],
    },
    discountPrice: {
        type: Number,
        default: 0,
    },
    images: [
        {
            public_id: {
                type: String,
                required: true,
            },
            url: {
                type: String,
                required: true,
            },
        },
    ],
    brand: {
        name: {
            type: String,
            required: true,
        },
        logo: {
            public_id: {
                type: String,
                required: true,
            },
            url: {
                type: String,
                required: true,
            },
        },
    },
    category: {
        type: String,
        required: [true, "Please enter product category"],
    },
    stock: {
        type: Number,
        required: [true, "Please enter product stock"],
        default: 1,
    },
    warranty: {
        type: Number,
        default: 1,
    },
    corpcultureWarranty: {
        type: String,
        default: "",
    },
    orderReferenceNo: {
        type: String,
        default: "",
    },
    hsn: {
        type: String,
        trim: true,
        default: "",
    },
    gstType: [
        {
            type: mongoose.Schema.ObjectId,
            ref: "GST",
        },
    ],
    ratings: {
        type: Number,
        default: 0,
    },
    numOfReviews: {
        type: Number,
        default: 0,
    },
    sendInvoice: {
        type: Boolean,
        default: false,
    },
    isInstalation: {
        type: Boolean,
        default: false,
    },
    reviews: [
        {
            user: {
                type: mongoose.Schema.ObjectId,
                ref: "User",
                required: true,
            },
            name: {
                type: String,
                required: true,
            },
            rating: {
                type: Number,
                required: true,
            },
            comment: {
                type: String,
                required: true,
            },
        },
    ],

    seller: {
        type: mongoose.Schema.ObjectId,
        ref: "User",
    },
    createdAt: {
        type: Date,
        default: Date.now,
    },
});

productSchema.plugin(softDeletePlugin);

export default mongoose.model("Product", productSchema);
