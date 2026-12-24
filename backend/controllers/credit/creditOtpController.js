import crypto from "crypto";
import CreditOtp from "../../models/creditOtpModel.js";
import companyModel from "../../models/companyModel.js";
import { sendCreditOtpSms, getSmsRemainingCredits } from "../../utils/sendCreditOtpSms.js";
import { userCanAccessCompany } from "../../utils/companyCreditUtil.js";
import { isActiveContactStatus } from "../../utils/companyMemberUtil.js";

const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

const hashValue = (value) =>
    crypto.createHash("sha256").update(String(value)).digest("hex");

const normalizePhone = (value) => String(value || "").replace(/\D/g, "");

const maskPhone = (phone) => {
    const digits = normalizePhone(phone);
    if (digits.length < 4) return digits;
    return `${"*".repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
};

const getCreditOtpRecipients = (company) => {
    if (!company || !Array.isArray(company.contactPersons)) return [];
    return company.contactPersons
        .filter(
            (person) =>
                person &&
                Boolean(person.canReceiveCreditOtp) &&
                isActiveContactStatus(person.status)
        )
        .map((person) => ({
            name: String(person.name || "").trim(),
            mobile: normalizePhone(person.mobile),
            email: String(person.email || "").trim(),
            designation: String(person.designation || "").trim(),
        }))
        .filter((person) => person.name && person.mobile.length >= 10);
};

export const listCreditOtpRecipients = async (req, res) => {
    try {
        const companyId = String(req.query?.companyId || "").trim();
        if (!companyId) {
            return res.status(400).send({
                success: false,
                message: "companyId is required",
            });
        }

        const canAccess = await userCanAccessCompany(req.user, companyId);
        if (!canAccess) {
            return res.status(403).send({
                success: false,
                message: "You do not have access to this company",
            });
        }

        const company = await companyModel.findById(companyId).lean();
        if (!company) {
            return res.status(404).send({
                success: false,
                message: "Company not found",
            });
        }

        const recipients = getCreditOtpRecipients(company);
        return res.status(200).send({
            success: true,
            recipients,
            companyName: company.companyName || "",
        });
    } catch (error) {
        console.error("Error listing credit OTP recipients:", error);
        return res.status(500).send({
            success: false,
            message: "Failed to load OTP recipients",
            error: error.message,
        });
    }
};

export const sendCreditCheckoutOtp = async (req, res) => {
    try {
        const companyId = String(req.body?.companyId || "").trim();
        const recipientMobile = normalizePhone(req.body?.recipientMobile);

        if (!companyId) {
            return res.status(400).send({
                success: false,
                message: "Select a company to send credit OTP",
            });
        }
        if (!recipientMobile || recipientMobile.length < 10) {
            return res.status(400).send({
                success: false,
                message: "Select a contact person to receive the OTP",
            });
        }

        const canAccess = await userCanAccessCompany(req.user, companyId);
        if (!canAccess) {
            return res.status(403).send({
                success: false,
                message: "You do not have access to this company",
            });
        }

        const company = await companyModel.findById(companyId).lean();
        if (!company) {
            return res.status(404).send({
                success: false,
                message: "Company not found",
            });
        }

        const recipients = getCreditOtpRecipients(company);
        const selected = recipients.find(
            (person) => person.mobile === recipientMobile || person.mobile.slice(-10) === recipientMobile.slice(-10)
        );
        if (!selected) {
            return res.status(400).send({
                success: false,
                message:
                    "Selected contact is not allowed to receive credit OTP. Ask admin to enable OTP recipients on the company.",
            });
        }

        const phone = selected.mobile.slice(-10);
        const otp = String(crypto.randomInt(100000, 1000000));
        await CreditOtp.deleteMany({ userId: req.user._id, consumed: false });

        const otpDoc = await CreditOtp.create({
            userId: req.user._id,
            phone,
            otpHash: hashValue(otp),
            expiresAt: new Date(Date.now() + OTP_TTL_MS),
            companyId,
            recipientName: selected.name,
        });

        const sms = await sendCreditOtpSms(phone, otp);
        if (sms.configured && !sms.sent) {
            return res.status(502).send({
                success: false,
                message: sms.message || "Failed to send OTP SMS",
            });
        }
        if (sms.messageId) {
            otpDoc.smsMessageId = String(sms.messageId);
            await otpDoc.save();
        }

        return res.status(200).send({
            success: true,
            message: sms.sent
                ? `OTP sent to ${selected.name} (${maskPhone(phone)})`
                : `OTP generated for ${selected.name} (${maskPhone(phone)}). SMS API is not configured yet.`,
            phoneMasked: maskPhone(phone),
            recipientName: selected.name,
            smsSent: Boolean(sms.sent),
            // Until SMS is connected, return OTP so checkout can still be verified locally.
            ...(!sms.configured ? { otpPreview: otp } : {}),
        });
    } catch (error) {
        console.error("Error sending credit OTP:", error);
        return res.status(500).send({
            success: false,
            message: "Failed to send OTP",
            error: error.message,
        });
    }
};

export const verifyCreditCheckoutOtp = async (req, res) => {
    try {
        const otp = String(req.body?.otp || "").trim();
        if (!/^\d{6}$/.test(otp)) {
            return res.status(400).send({
                success: false,
                message: "Enter the 6-digit OTP",
            });
        }

        const record = await CreditOtp.findOne({
            userId: req.user._id,
            consumed: false,
        }).sort({ createdAt: -1 });

        if (!record) {
            return res.status(400).send({
                success: false,
                message: "OTP not found. Request a new OTP.",
            });
        }

        if (record.expiresAt.getTime() < Date.now()) {
            return res.status(400).send({
                success: false,
                message: "OTP expired. Request a new OTP.",
            });
        }

        if (record.attempts >= MAX_ATTEMPTS) {
            return res.status(429).send({
                success: false,
                message: "Too many invalid attempts. Request a new OTP.",
            });
        }

        if (record.otpHash !== hashValue(otp)) {
            record.attempts += 1;
            await record.save();
            return res.status(400).send({
                success: false,
                message: "Invalid OTP",
            });
        }

        const verifyToken = crypto.randomBytes(24).toString("hex");
        record.verified = true;
        record.verifyToken = hashValue(verifyToken);
        await record.save();

        return res.status(200).send({
            success: true,
            message: "OTP verified",
            creditOtpToken: verifyToken,
        });
    } catch (error) {
        console.error("Error verifying credit OTP:", error);
        return res.status(500).send({
            success: false,
            message: "Failed to verify OTP",
            error: error.message,
        });
    }
};

export const getSmsCreditsForAdmin = async (_req, res) => {
    try {
        const summary = await getSmsRemainingCredits();
        return res.status(200).send({
            success: true,
            ...summary,
        });
    } catch (error) {
        console.error("Error fetching SMS credits:", error);
        return res.status(500).send({
            success: false,
            message: "Failed to fetch SMS credits",
            error: error.message,
        });
    }
};

export const consumeCreditCheckoutOtp = async (userId, creditOtpToken) => {
    if (!userId || !creditOtpToken) return false;
    const record = await CreditOtp.findOne({
        userId,
        verified: true,
        consumed: false,
        verifyToken: hashValue(creditOtpToken),
        expiresAt: { $gt: new Date() },
    });
    if (!record) return false;
    record.consumed = true;
    await record.save();
    return true;
};
