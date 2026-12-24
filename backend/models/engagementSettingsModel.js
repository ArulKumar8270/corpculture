import mongoose from "mongoose";

const groupSchema = new mongoose.Schema(
    {
        id: { type: String, required: true },
        name: { type: String, required: true },
        visible: { type: Boolean, default: true },
    },
    { _id: false }
);

const birthdayLevelSchema = new mongoose.Schema(
    {
        code: { type: String, required: true },
        designation: { type: String, required: true },
        price: { type: Number, default: 0 },
        templateId: { type: Number, default: 1 },
    },
    { _id: false }
);

const birthdayTemplateSchema = new mongoose.Schema(
    {
        id: { type: Number, required: true },
        title: { type: String, default: "" },
        content: { type: String, default: "" },
    },
    { _id: false }
);

export const DEFAULT_ENGAGEMENT_SETTINGS = {
    videoUploadEnabled: true,
    videoChargesEnabled: true,
    defaultVideoCharge: 200,
    engineerVisitCharge: 500,
    serviceCharge: 500,
    videoCreditOptionEnabled: true,
    noticeBoardType: "All",
    salesGroups: [
        { id: "stationery", name: "Stationery Group", visible: true },
        { id: "cctv-sales", name: "CCTV Camera Group", visible: true },
        { id: "computer-sales", name: "Computer Group", visible: true },
        { id: "printer-sales", name: "Printer Group", visible: true },
    ],
    serviceGroups: [
        { id: "cctv-service", name: "CCTV Camera Group", visible: true },
        { id: "ac-service", name: "AC Group", visible: true },
        { id: "computer-service", name: "Computer Group", visible: true },
        { id: "printer-service", name: "Printer Group", visible: true },
        { id: "coffee-service", name: "Coffee Machine Group", visible: true },
        { id: "projector-service", name: "Projector Group", visible: true },
    ],
    birthdayLevels: [
        { code: "P1", designation: "Manager", price: 1500, templateId: 1 },
        { code: "P2", designation: "TL", price: 1000, templateId: 2 },
        { code: "P3", designation: "Accountant", price: 500, templateId: 2 },
        { code: "P4", designation: "Service", price: 500, templateId: 2 },
        { code: "P5", designation: "ETC", price: 200, templateId: 3 },
    ],
    birthdayTemplates: [
        { id: 1, title: "Template 1", content: "Happy Birthday {name}. Enjoy a gift coupon of Rs.{price}." },
        { id: 2, title: "Template 2", content: "Happy Birthday {name}. Your {designation} coupon value is Rs.{price}." },
        { id: 3, title: "Template 3", content: "Happy Birthday {name}. A special coupon of Rs.{price} is waiting for you." },
        { id: 4, title: "Template 4", content: "Happy Birthday {name}. Service team wish with coupon Rs.{price}." },
    ],
    departmentContacts: {
        Purchase: { name: "Purchase", phone: "", email: "" },
        IT: { name: "IT Department", phone: "", email: "" },
        Accounts: { name: "Accounts", phone: "", email: "" },
        Other: { name: "Other", phone: "", email: "" },
    },
    birthdayCouponEnabled: true,
    birthdayRandomCoupon: true,
    birthdayAutoSend: false,
    noticeAutoSend: false,
    birthdayWishTemplates: [
        { code: "P1", content: "Happy Birthday {name}. Manager wish with coupon Rs.{price}. Coupon: {coupon}" },
        { code: "P2", content: "Happy Birthday {name}. TL wish with coupon Rs.{price}. Coupon: {coupon}" },
        { code: "P3", content: "Happy Birthday {name}. Accountant wish with coupon Rs.{price}. Coupon: {coupon}" },
        { code: "P4", content: "Happy Birthday {name}. Service wish with coupon Rs.{price}. Coupon: {coupon}" },
    ],
    birthdayMessageLevels: ["P1", "P2", "P3", "P4", "P5"],
    deliverySettings: {
        smtpHost: "",
        smtpPort: 587,
        smtpUser: "",
        smtpPass: "",
        smtpFrom: "",
        whatsappToken: "",
        whatsappPhoneNumberId: "",
        smsTemplateId: "",
    },
};

const engagementSettingsSchema = new mongoose.Schema(
    {
        videoUploadEnabled: { type: Boolean, default: true },
        videoChargesEnabled: { type: Boolean, default: true },
        defaultVideoCharge: { type: Number, default: 200 },
        engineerVisitCharge: { type: Number, default: 500 },
        serviceCharge: { type: Number, default: 500 },
        videoCreditOptionEnabled: { type: Boolean, default: true },
        noticeBoardType: { type: String, enum: ["All", "Separate"], default: "All" },
        salesGroups: { type: [groupSchema], default: DEFAULT_ENGAGEMENT_SETTINGS.salesGroups },
        serviceGroups: { type: [groupSchema], default: DEFAULT_ENGAGEMENT_SETTINGS.serviceGroups },
        birthdayLevels: { type: [birthdayLevelSchema], default: DEFAULT_ENGAGEMENT_SETTINGS.birthdayLevels },
        birthdayTemplates: { type: [birthdayTemplateSchema], default: DEFAULT_ENGAGEMENT_SETTINGS.birthdayTemplates },
        birthdayCouponEnabled: { type: Boolean, default: true },
        birthdayRandomCoupon: { type: Boolean, default: true },
        birthdayAutoSend: { type: Boolean, default: false },
        noticeAutoSend: { type: Boolean, default: false },
        departmentContacts: {
            type: mongoose.Schema.Types.Mixed,
            default: DEFAULT_ENGAGEMENT_SETTINGS.departmentContacts,
        },
        birthdayWishTemplates: {
            type: mongoose.Schema.Types.Mixed,
            default: DEFAULT_ENGAGEMENT_SETTINGS.birthdayWishTemplates,
        },
        birthdayMessageLevels: {
            type: [String],
            default: DEFAULT_ENGAGEMENT_SETTINGS.birthdayMessageLevels,
        },
        deliverySettings: {
            type: mongoose.Schema.Types.Mixed,
            default: DEFAULT_ENGAGEMENT_SETTINGS.deliverySettings,
        },
    },
    { timestamps: true }
);

export default mongoose.model("EngagementSettings", engagementSettingsSchema);
