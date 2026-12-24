import express from "express";
import { optionalSignIn, requireSignIn } from "../middleware/authMiddleware.js";
import { requireAnyPermission, requirePermission } from "../middleware/permissionMiddleware.js";
import {
    getEngagementSettings,
    getPublicEngagementSettings,
    updateEngagementSettings,
} from "../controllers/engagement/settingsController.js";
import {
    createQrComplaint,
    customerEditQrComplaint,
    getQrCompany,
    listCustomerQrComplaints,
    listQrCompanies,
    listQrComplaints,
    lookupQrCustomer,
    sendQrComplaint,
    updateQrComplaint,
} from "../controllers/engagement/qrComplaintController.js";
import {
    createNoticePost,
    deleteNoticePost,
    getPublicNoticeBoard,
    listNoticePosts,
    updateNoticePost,
} from "../controllers/engagement/noticeBoardController.js";
import {
    createCustomerNotice,
    listCustomerNotices,
    sendCustomerNotice,
    updateCustomerNotice,
} from "../controllers/engagement/customerNoticeController.js";
import {
    checkBirthdayCoupon,
    listBirthdayPeople,
    redeemBirthdayCoupon,
    sendBirthdayWish,
} from "../controllers/engagement/birthdayController.js";
import {
    confirmVideoPayment,
    createVideoCase,
    customerEditVideoCase,
    getPublicVideoSettings,
    listVideoCases,
    listVideoCasesByCompany,
    listVideoCasesByMobile,
    payVideoCase,
    updateVideoCase,
} from "../controllers/engagement/videoServiceController.js";

const engagementViewKeys = [
    "otherSettingsCompanyQr",
    "otherSettingsQrComplaints",
    "otherSettingsNoticeBoard",
    "otherSettingsCustomerNotices",
    "otherSettingsBirthday",
    "otherSettingsVideoService",
];

const router = express.Router();

router.get("/public/settings", getPublicEngagementSettings);
router.get("/public/qr/companies", requireSignIn, listQrCompanies);
router.get("/public/qr/company/:companyId", getQrCompany);
router.get("/public/qr/lookup", lookupQrCustomer);
router.post("/public/qr/complaints", createQrComplaint);
router.get("/public/qr/complaints", optionalSignIn, listCustomerQrComplaints);
router.put("/public/qr/complaints/:id", optionalSignIn, customerEditQrComplaint);
router.get("/public/notice-board", getPublicNoticeBoard);
router.get("/public/video/settings", getPublicVideoSettings);
router.post("/public/video/cases", optionalSignIn, createVideoCase);
router.get("/public/video/company/:companyId", requireSignIn, listVideoCasesByCompany);
router.get("/public/video/cases/:mobile", optionalSignIn, listVideoCasesByMobile);
router.put("/public/video/cases/:id", optionalSignIn, customerEditVideoCase);
router.post("/public/video/cases/:id/pay", payVideoCase);
router.get("/public/video/pay/confirm", confirmVideoPayment);
router.post("/public/video/pay/confirm", confirmVideoPayment);
router.get("/public/birthday/coupon", checkBirthdayCoupon);
router.post("/public/birthday/coupon/redeem", redeemBirthdayCoupon);

router.get("/settings", requireSignIn, requireAnyPermission(engagementViewKeys, "view"), getEngagementSettings);
router.put("/settings", requireSignIn, requireAnyPermission(engagementViewKeys, "edit"), updateEngagementSettings);

router.get("/qr/complaints", requireSignIn, requirePermission("otherSettingsQrComplaints", "view"), listQrComplaints);
router.put("/qr/complaints/:id", requireSignIn, requirePermission("otherSettingsQrComplaints", "edit"), updateQrComplaint);
router.post("/qr/complaints/:id/send", requireSignIn, requirePermission("otherSettingsQrComplaints", "edit"), sendQrComplaint);

router.get("/notice-posts", requireSignIn, requirePermission("otherSettingsNoticeBoard", "view"), listNoticePosts);
router.post("/notice-posts", requireSignIn, requirePermission("otherSettingsNoticeBoard", "add"), createNoticePost);
router.put("/notice-posts/:id", requireSignIn, requirePermission("otherSettingsNoticeBoard", "edit"), updateNoticePost);
router.delete("/notice-posts/:id", requireSignIn, requirePermission("otherSettingsNoticeBoard", "delete"), deleteNoticePost);

router.get("/customer-notices", requireSignIn, requirePermission("otherSettingsCustomerNotices", "view"), listCustomerNotices);
router.post("/customer-notices", requireSignIn, requirePermission("otherSettingsCustomerNotices", "add"), createCustomerNotice);
router.put("/customer-notices/:id", requireSignIn, requirePermission("otherSettingsCustomerNotices", "edit"), updateCustomerNotice);
router.post("/customer-notices/:id/send", requireSignIn, requirePermission("otherSettingsCustomerNotices", "edit"), sendCustomerNotice);

router.get("/birthdays", requireSignIn, requirePermission("otherSettingsBirthday", "view"), listBirthdayPeople);
router.post("/birthdays/send", requireSignIn, requirePermission("otherSettingsBirthday", "edit"), sendBirthdayWish);
router.post("/birthdays/coupon/redeem", requireSignIn, requirePermission("otherSettingsBirthday", "edit"), redeemBirthdayCoupon);

router.get("/video/cases", requireSignIn, requirePermission("otherSettingsVideoService", "view"), listVideoCases);
router.put("/video/cases/:id", requireSignIn, requirePermission("otherSettingsVideoService", "edit"), updateVideoCase);

export default router;
