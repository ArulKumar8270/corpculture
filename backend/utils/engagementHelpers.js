import nodemailer from "nodemailer";
import EngagementSettings, { DEFAULT_ENGAGEMENT_SETTINGS } from "../models/engagementSettingsModel.js";
import EngagementSendLog from "../models/engagementSendLogModel.js";

export const digitsOnly = (value) => String(value || "").replace(/\D/g, "").slice(-10);

const mergeSettingsDefaults = async (settings) => {
    let dirty = false;
    const templates = [...(settings.birthdayTemplates || [])];
    DEFAULT_ENGAGEMENT_SETTINGS.birthdayTemplates.forEach((item) => {
        if (!templates.some((row) => Number(row.id) === Number(item.id))) {
            templates.push(item);
            dirty = true;
        }
    });
    if (dirty) settings.birthdayTemplates = templates;

    const levels = [...(settings.birthdayLevels || [])];
    DEFAULT_ENGAGEMENT_SETTINGS.birthdayLevels.forEach((item) => {
        const found = levels.find((row) => row.code === item.code);
        if (!found) {
            levels.push(item);
            dirty = true;
        } else if (item.code === "P4" && Number(found.templateId) === 4) {
            found.templateId = 2;
            dirty = true;
        }
    });
    if (dirty) settings.birthdayLevels = levels;

    if (!settings.departmentContacts || typeof settings.departmentContacts !== "object") {
        settings.departmentContacts = DEFAULT_ENGAGEMENT_SETTINGS.departmentContacts;
        dirty = true;
    }
    if (!Array.isArray(settings.birthdayWishTemplates) || settings.birthdayWishTemplates.length < 4) {
        settings.birthdayWishTemplates = DEFAULT_ENGAGEMENT_SETTINGS.birthdayWishTemplates;
        dirty = true;
    }
    if (!Array.isArray(settings.birthdayMessageLevels) || !settings.birthdayMessageLevels.length) {
        settings.birthdayMessageLevels = DEFAULT_ENGAGEMENT_SETTINGS.birthdayMessageLevels;
        dirty = true;
    }
    if (!settings.deliverySettings || typeof settings.deliverySettings !== "object") {
        settings.deliverySettings = DEFAULT_ENGAGEMENT_SETTINGS.deliverySettings;
        dirty = true;
    }
    if (dirty) await settings.save();
    return settings;
};

export const getOrCreateEngagementSettings = async () => {
    let settings = await EngagementSettings.findOne();
    if (!settings) {
        settings = await EngagementSettings.create(DEFAULT_ENGAGEMENT_SETTINGS);
    }
    return mergeSettingsDefaults(settings);
};

export const publicSettingsPayload = (settings) => ({
    videoUploadEnabled: settings.videoUploadEnabled,
    videoChargesEnabled: settings.videoChargesEnabled,
    defaultVideoCharge: settings.defaultVideoCharge,
    engineerVisitCharge: settings.engineerVisitCharge,
    serviceCharge: settings.serviceCharge,
    videoCreditOptionEnabled: settings.videoCreditOptionEnabled,
    noticeBoardType: settings.noticeBoardType,
    salesGroups: settings.salesGroups,
    serviceGroups: settings.serviceGroups,
    birthdayLevels: settings.birthdayLevels,
    birthdayTemplates: settings.birthdayTemplates,
    birthdayCouponEnabled: settings.birthdayCouponEnabled,
    birthdayRandomCoupon: settings.birthdayRandomCoupon,
});

const pingSms = async (phone, message) => {
    const settings = await getOrCreateEngagementSettings();
    const key = String(process.env.PING4SMS_API_KEY || process.env.SMS_API_KEY || "").trim();
    const sendUrl = String(process.env.SMS_API_URL || "https://site.ping4sms.com/api/smsapi").trim();
    const sender = String(process.env.SMS_SENDER_ID || "PNGOTP").trim();
    const route = String(process.env.SMS_ROUTE || "2").trim();
    const templateId = String(
        settings.deliverySettings?.smsTemplateId || process.env.SMS_NOTICE_TEMPLATE_ID || process.env.SMS_TEMPLATE_ID || ""
    )
        .replace(/'/g, "")
        .trim();
    const number = digitsOnly(phone);
    if (!key) {
        return { ok: false, detail: "SMS API is not configured" };
    }
    if (number.length !== 10) {
        return { ok: false, detail: "Invalid mobile number" };
    }
    try {
        const params = new URLSearchParams({
            key,
            route,
            sender,
            number,
            sms: String(message || "").slice(0, 300),
        });
        if (templateId) params.set("templateid", templateId);
        const response = await fetch(`${sendUrl}?${params.toString()}`);
        const text = await response.text();
        const code = Number(String(text).trim());
        if (!response.ok || (Number.isFinite(code) && code >= 101 && code <= 110)) {
            return { ok: false, detail: text || "SMS send failed" };
        }
        return { ok: true, detail: text };
    } catch (error) {
        return { ok: false, detail: error.message || "SMS send failed" };
    }
};

const sendWhatsAppApi = async (phone, message) => {
    const settings = await getOrCreateEngagementSettings();
    const token = String(
        settings.deliverySettings?.whatsappToken || process.env.WHATSAPP_TOKEN || process.env.WHATSAPP_ACCESS_TOKEN || ""
    ).trim();
    const phoneNumberId = String(settings.deliverySettings?.whatsappPhoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim();
    const number = digitsOnly(phone);
    if (!token || !phoneNumberId || number.length !== 10) {
        return { ok: false, detail: "WhatsApp API is not configured" };
    }
    try {
        const response = await fetch(`https://graph.facebook.com/v19.0/${phoneNumberId}/messages`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                messaging_product: "whatsapp",
                to: `91${number}`,
                type: "text",
                text: { body: String(message || "").slice(0, 4000) },
            }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            return { ok: false, detail: data?.error?.message || `WhatsApp API status ${response.status}` };
        }
        return { ok: true, detail: data?.messages?.[0]?.id || "WhatsApp sent" };
    } catch (error) {
        return { ok: false, detail: error.message || "WhatsApp send failed" };
    }
};

const sendSmtpMail = async ({ to, subject, message }) => {
    const settings = await getOrCreateEngagementSettings();
    const host = String(settings.deliverySettings?.smtpHost || process.env.SMTP_HOST || "").trim();
    const user = String(settings.deliverySettings?.smtpUser || process.env.SMTP_USER || "").trim();
    const pass = String(settings.deliverySettings?.smtpPass || process.env.SMTP_PASS || "").trim();
    const from = String(settings.deliverySettings?.smtpFrom || process.env.SMTP_FROM || user || "noreply@corpculture.in").trim();
    if (!host || !user || !pass || !to) {
        return { ok: false, detail: "SMTP mail is not configured" };
    }
    try {
        const transporter = nodemailer.createTransport({
            host,
            port: Number(settings.deliverySettings?.smtpPort || process.env.SMTP_PORT || 587),
            secure: String(process.env.SMTP_SECURE || "").toLowerCase() === "true",
            auth: { user, pass },
        });
        const info = await transporter.sendMail({
            from,
            to,
            subject: subject || "Corpculture",
            text: message || "",
        });
        return { ok: true, detail: info.messageId || "Mail sent" };
    } catch (error) {
        return { ok: false, detail: error.message || "Mail send failed" };
    }
};

export const dispatchEngagementMessage = async ({
    kind,
    channel,
    recipient,
    email,
    phone,
    message,
    refId,
}) => {
    const normalizedChannel = String(channel || "").trim();
    let status = "Logged";
    let detail = "";
    let actionUrl = "";

    if (normalizedChannel === "WhatsApp" || normalizedChannel === "whatsapp") {
        const number = digitsOnly(phone || recipient);
        actionUrl = number
            ? `https://wa.me/91${number}?text=${encodeURIComponent(message || "")}`
            : "";
        const api = await sendWhatsAppApi(phone || recipient, message);
        if (api.ok) {
            status = "Sent";
            detail = api.detail;
        } else {
            const sms = await pingSms(phone || recipient, message);
            if (sms.ok) {
                status = "Sent";
                detail = `WhatsApp API unavailable. SMS sent: ${sms.detail}`;
            } else {
                status = actionUrl ? "Ready" : "Failed";
                detail = `${api.detail}. SMS: ${sms.detail}`;
            }
        }
    } else if (normalizedChannel === "Mail" || normalizedChannel === "mail") {
        const to = String(email || recipient || "").trim();
        actionUrl = to
            ? `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent("Corpculture")}&body=${encodeURIComponent(message || "")}`
            : "";
        if (process.env.ENGAGEMENT_MAIL_WEBHOOK && to) {
            try {
                const response = await fetch(process.env.ENGAGEMENT_MAIL_WEBHOOK, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ to, subject: "Corpculture", message, kind }),
                });
                status = response.ok ? "Sent" : "Failed";
                detail = `Mail webhook status ${response.status}`;
            } catch (error) {
                status = "Failed";
                detail = error.message || "Mail webhook failed";
            }
        } else {
            const smtp = await sendSmtpMail({ to, subject: "Corpculture", message });
            if (smtp.ok) {
                status = "Sent";
                detail = smtp.detail;
            } else {
                status = actionUrl ? "Ready" : "Failed";
                detail = smtp.detail;
            }
        }
    } else if (normalizedChannel === "SMS" || normalizedChannel === "MSG" || normalizedChannel === "msg") {
        const sms = await pingSms(phone || recipient, message);
        status = sms.ok ? "Sent" : "Failed";
        detail = sms.detail;
    } else {
        status = "Failed";
        detail = "Unknown channel";
    }

    await EngagementSendLog.create({
        kind,
        channel: normalizedChannel,
        recipient: recipient || email || phone || "",
        message: message || "",
        status,
        detail,
        refId: refId || "",
    });

    return { status, detail, actionUrl };
};

export const dispatchAllChannels = async ({ kind, channels, recipient, email, phone, message, refId }) => {
    const selected = [];
    if (channels?.whatsapp) selected.push("WhatsApp");
    if (channels?.mail) selected.push("Mail");
    if (channels?.msg) selected.push("MSG");
    const list = selected.length ? selected : ["WhatsApp"];
    const results = [];
    for (const channel of list) {
        results.push(
            await dispatchEngagementMessage({
                kind,
                channel,
                recipient,
                email,
                phone,
                message,
                refId,
            })
        );
    }
    return results;
};

export const randomCouponCode = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "CC";
    for (let i = 0; i < 8; i += 1) {
        code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
};

export const matchBirthdayLevel = (designation, levels = []) => {
    const value = String(designation || "").trim().toLowerCase();
    const found = (levels || []).find((level) => String(level.designation || "").trim().toLowerCase() === value);
    if (found) return found;
    if (value.includes("manager")) return levels.find((l) => l.code === "P1") || levels[0];
    if (value.includes("tl") || value.includes("team")) return levels.find((l) => l.code === "P2") || levels[0];
    if (value.includes("account")) return levels.find((l) => l.code === "P3") || levels[0];
    if (value.includes("service")) return levels.find((l) => l.code === "P4") || levels[0];
    return levels.find((l) => l.code === "P5") || levels[levels.length - 1] || { code: "P5", designation: "ETC", price: 200, templateId: 3 };
};

export const fillBirthdayTemplate = (content, person) =>
    String(content || "")
        .replaceAll("{name}", person.name || "")
        .replaceAll("{designation}", person.designation || "")
        .replaceAll("{price}", String(person.price ?? ""))
        .replaceAll("{coupon}", person.couponCode || "")
        .replaceAll("{company}", person.companyName || "");

export const isBirthdayToday = (dob) => {
    const raw = String(dob || "").trim();
    if (!raw) return false;
    const today = new Date();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const dd = String(today.getDate()).padStart(2, "0");
    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
        return raw.slice(5, 7) === mm && raw.slice(8, 10) === dd;
    }
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return false;
    return parsed.getMonth() === today.getMonth() && parsed.getDate() === today.getDate();
};
