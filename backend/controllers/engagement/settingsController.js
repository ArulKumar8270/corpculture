import {
    getOrCreateEngagementSettings,
    publicSettingsPayload,
} from "../../utils/engagementHelpers.js";

export const getPublicEngagementSettings = async (_req, res) => {
    try {
        const settings = await getOrCreateEngagementSettings();
        res.status(200).send({ success: true, settings: publicSettingsPayload(settings) });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to load settings" });
    }
};

export const getEngagementSettings = async (_req, res) => {
    try {
        const settings = await getOrCreateEngagementSettings();
        res.status(200).send({ success: true, settings });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to load settings" });
    }
};

export const updateEngagementSettings = async (req, res) => {
    try {
        const settings = await getOrCreateEngagementSettings();
        const allowed = [
            "videoUploadEnabled",
            "videoChargesEnabled",
            "defaultVideoCharge",
            "engineerVisitCharge",
            "serviceCharge",
            "videoCreditOptionEnabled",
            "noticeBoardType",
            "salesGroups",
            "serviceGroups",
            "birthdayLevels",
            "birthdayTemplates",
            "birthdayCouponEnabled",
            "birthdayRandomCoupon",
            "birthdayAutoSend",
            "noticeAutoSend",
            "departmentContacts",
            "birthdayWishTemplates",
            "birthdayMessageLevels",
            "deliverySettings",
        ];
        allowed.forEach((key) => {
            if (req.body[key] === undefined) return;
            if (key === "deliverySettings") {
                const next = { ...(settings.deliverySettings || {}), ...req.body.deliverySettings };
                if (!String(req.body.deliverySettings?.smtpPass || "").trim()) {
                    next.smtpPass = settings.deliverySettings?.smtpPass || "";
                }
                if (!String(req.body.deliverySettings?.whatsappToken || "").trim()) {
                    next.whatsappToken = settings.deliverySettings?.whatsappToken || "";
                }
                settings.deliverySettings = next;
                return;
            }
            settings[key] = req.body[key];
        });
        await settings.save();
        res.status(200).send({ success: true, message: "Settings saved", settings });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to save settings" });
    }
};
