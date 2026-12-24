import Company from "../../models/companyModel.js";
import BirthdaySend from "../../models/birthdaySendModel.js";
import {
    dispatchEngagementMessage,
    fillBirthdayTemplate,
    getOrCreateEngagementSettings,
    isBirthdayToday,
    matchBirthdayLevel,
    randomCouponCode,
} from "../../utils/engagementHelpers.js";

const buildPeople = async () => {
    const settings = await getOrCreateEngagementSettings();
    const companies = await Company.find().sort({ companyName: 1 });
    const people = [];
    companies.forEach((company) => {
        (company.contactPersons || []).forEach((person) => {
            if (person.status && person.status !== "Active") return;
            const level = matchBirthdayLevel(person.designation, settings.birthdayLevels);
            const wishTemplate = (settings.birthdayWishTemplates || []).find((item) => item.code === level.code);
            const template =
                wishTemplate ||
                (settings.birthdayTemplates || []).find((item) => Number(item.id) === Number(level.templateId)) ||
                settings.birthdayTemplates?.[0];
            people.push({
                companyId: company._id,
                companyName: company.companyName,
                name: person.name,
                mobile: person.mobile,
                email: person.email,
                designation: person.designation || level.designation,
                dob: person.dob || "",
                levelCode: level.code,
                price: level.price,
                templateId: level.templateId,
                templateContent: template?.content || "",
                isToday: isBirthdayToday(person.dob),
            });
        });
    });
    return { settings, people };
};

export const listBirthdayPeople = async (_req, res) => {
    try {
        const { settings, people } = await buildPeople();
        const year = new Date().getFullYear();
        const sends = await BirthdaySend.find({ year }).sort({ createdAt: -1 });
        res.status(200).send({ success: true, settings, people, sends });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to load birthday list" });
    }
};

export const redeemBirthdayCoupon = async (req, res) => {
    try {
        const couponCode = String(req.body.couponCode || req.query.couponCode || "").trim().toUpperCase();
        if (!couponCode) return res.status(400).send({ success: false, message: "Enter a coupon code" });
        const send = await BirthdaySend.findOne({ couponCode: { $regex: `^${couponCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } });
        if (!send) return res.status(404).send({ success: false, message: "Coupon not found" });
        if (send.couponUsed) {
            return res.status(400).send({ success: false, message: "Coupon already used", send });
        }
        send.couponUsed = true;
        send.couponUsedAt = new Date();
        send.couponRedeemedBy = String(req.body.redeemedBy || send.personName || "").trim();
        await send.save();
        res.status(200).send({ success: true, message: "Coupon redeemed", send });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to redeem coupon" });
    }
};

export const checkBirthdayCoupon = async (req, res) => {
    try {
        const couponCode = String(req.query.couponCode || "").trim().toUpperCase();
        const send = await BirthdaySend.findOne({ couponCode: { $regex: `^${couponCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } });
        if (!send) return res.status(404).send({ success: false, message: "Coupon not found" });
        res.status(200).send({
            success: true,
            coupon: {
                couponCode: send.couponCode,
                personName: send.personName,
                companyName: send.companyName,
                price: send.price,
                couponUsed: send.couponUsed,
            },
        });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to check coupon" });
    }
};

export const sendBirthdayWish = async (req, res) => {
    try {
        const settings = await getOrCreateEngagementSettings();
        const {
            companyId,
            name,
            channel = "WhatsApp",
            couponCode,
        } = req.body;
        const company = await Company.findById(companyId);
        if (!company) return res.status(404).send({ success: false, message: "Company not found" });
        const person = (company.contactPersons || []).find((item) => item.name === name);
        if (!person) return res.status(404).send({ success: false, message: "Person not found" });

        const level = matchBirthdayLevel(person.designation, settings.birthdayLevels);
        const allowedLevels = settings.birthdayMessageLevels || [];
        if (allowedLevels.length && !allowedLevels.includes(level.code)) {
            return res.status(400).send({ success: false, message: `Birthday message is turned off for ${level.code}` });
        }
        const wishTemplate = (settings.birthdayWishTemplates || []).find((item) => item.code === level.code);
        const template =
            wishTemplate ||
            (settings.birthdayTemplates || []).find((item) => Number(item.id) === Number(level.templateId)) ||
            settings.birthdayTemplates?.[0];
        const code =
            couponCode ||
            (settings.birthdayCouponEnabled
                ? settings.birthdayRandomCoupon
                    ? randomCouponCode()
                    : `${level.code}${new Date().getFullYear()}${String(person.mobile || "").slice(-4)}`
                : "");
        const payload = {
            name: person.name,
            designation: person.designation || level.designation,
            price: level.price,
            couponCode: code,
            companyName: company.companyName,
        };
        const message = `${fillBirthdayTemplate(template?.content, payload)}${code ? ` Coupon: ${code}` : ""}`;
        const result = await dispatchEngagementMessage({
            kind: "birthday",
            channel,
            recipient: person.name,
            email: person.email,
            phone: person.mobile,
            message,
            refId: String(company._id),
        });
        const send = await BirthdaySend.create({
            companyId: company._id,
            companyName: company.companyName,
            personName: person.name,
            mobile: person.mobile,
            email: person.email,
            designation: person.designation,
            dob: person.dob,
            levelCode: level.code,
            price: level.price,
            couponCode: code,
            message,
            channel,
            year: new Date().getFullYear(),
            status: result.status,
            sendResult: result.detail,
        });
        res.status(200).send({ success: true, send, result, message });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to send birthday wish" });
    }
};

export const runBirthdayAutomation = async () => {
    const settings = await getOrCreateEngagementSettings();
    if (!settings.birthdayAutoSend) return { ran: false, count: 0 };
    const { people, settings: loadedSettings } = await buildPeople();
    const year = new Date().getFullYear();
    const allowedLevels = loadedSettings.birthdayMessageLevels || [];
    let count = 0;
    for (const person of people.filter((item) => item.isToday && (!allowedLevels.length || allowedLevels.includes(item.levelCode)))) {
        const exists = await BirthdaySend.findOne({
            companyId: person.companyId,
            personName: person.name,
            year,
        });
        if (exists) continue;
        const fakeReq = {
            body: { companyId: person.companyId, name: person.name, channel: "WhatsApp" },
        };
        const fakeRes = {
            status() {
                return this;
            },
            send() {
                return this;
            },
        };
        await sendBirthdayWish(fakeReq, fakeRes);
        count += 1;
    }
    return { ran: true, count };
};
