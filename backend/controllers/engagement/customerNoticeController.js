import Company from "../../models/companyModel.js";
import CustomerNotice from "../../models/customerNoticeModel.js";
import { dispatchEngagementMessage, getOrCreateEngagementSettings } from "../../utils/engagementHelpers.js";

const defaultTemplates = () =>
    [1, 2, 3, 4, 5, 6].map((slot) => ({
        slot,
        selected: false,
        imageUrl: "",
        videoUrl: "",
        message: "",
        date: "",
    }));

export const listCustomerNotices = async (_req, res) => {
    try {
        const notices = await CustomerNotice.find().sort({ createdAt: -1 });
        res.status(200).send({ success: true, notices });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to load notices" });
    }
};

export const createCustomerNotice = async (req, res) => {
    try {
        const notice = await CustomerNotice.create({
            channels: req.body.channels || {},
            audience: req.body.audience || "All",
            customerIds: req.body.customerIds || [],
            customerKeys: req.body.customerKeys || [],
            templates: req.body.templates?.length ? req.body.templates : defaultTemplates(),
            sendMode: req.body.sendMode || "Manual",
            sendChannel: req.body.sendChannel || "",
        });
        res.status(201).send({ success: true, notice });
    } catch (error) {
        res.status(400).send({ success: false, message: error.message || "Failed to create notice" });
    }
};

export const updateCustomerNotice = async (req, res) => {
    try {
        const notice = await CustomerNotice.findByIdAndUpdate(req.params.id, req.body, { new: true });
        if (!notice) return res.status(404).send({ success: false, message: "Notice not found" });
        res.status(200).send({ success: true, notice });
    } catch (error) {
        res.status(400).send({ success: false, message: error.message || "Failed to update notice" });
    }
};

const collectRecipients = async (notice) => {
    const companies =
        notice.audience === "Separate"
            ? await Company.find({ _id: { $in: notice.customerIds || [] } })
            : await Company.find();
    const recipients = [];
    const selectedKeys = (notice.customerKeys || []).map((item) => `${item.companyId}:${String(item.mobile || "").replace(/\D/g, "").slice(-10)}`);
    companies.forEach((company) => {
        (company.contactPersons || []).forEach((person) => {
            const mobile = String(person.mobile || "").replace(/\D/g, "").slice(-10);
            if (notice.audience === "Separate" && selectedKeys.length && !selectedKeys.includes(`${company._id}:${mobile}`)) {
                return;
            }
            recipients.push({
                companyId: company._id,
                companyName: company.companyName,
                name: person.name,
                mobile: person.mobile,
                email: person.email,
            });
        });
    });
    return recipients;
};

const selectedTemplateMessage = (notice) => {
    const selected = (notice.templates || []).filter((item) => item.selected);
    const source = selected.length ? selected : notice.templates || [];
    return source
        .map((item) => [item.message, item.imageUrl, item.videoUrl, item.date].filter(Boolean).join(" | "))
        .filter(Boolean)
        .join("\n");
};

export const sendCustomerNotice = async (req, res) => {
    try {
        const notice = await CustomerNotice.findById(req.params.id);
        if (!notice) return res.status(404).send({ success: false, message: "Notice not found" });

        const channel = req.body.sendChannel || notice.sendChannel || "WhatsApp";
        const message = selectedTemplateMessage(notice) || "Corpculture notice";
        const recipients = await collectRecipients(notice);
        const results = [];
        const channels = {
            whatsapp: Boolean(notice.channels?.whatsapp),
            mail: Boolean(notice.channels?.mail),
            msg: Boolean(notice.channels?.msg),
        };
        if (!channels.whatsapp && !channels.mail && !channels.msg) {
            channels[channel === "Mail" ? "mail" : channel === "MSG" ? "msg" : "whatsapp"] = true;
        }

        for (const person of recipients) {
            const text = `${person.name ? `Hi ${person.name}, ` : ""}${message}`;
            const channelResults = [];
            if (channels.whatsapp) {
                channelResults.push(await dispatchEngagementMessage({
                    kind: "customer-notice",
                    channel: "WhatsApp",
                    recipient: person.name,
                    email: person.email,
                    phone: person.mobile,
                    message: text,
                    refId: String(notice._id),
                }));
            }
            if (channels.mail) {
                channelResults.push(await dispatchEngagementMessage({
                    kind: "customer-notice",
                    channel: "Mail",
                    recipient: person.name,
                    email: person.email,
                    phone: person.mobile,
                    message: text,
                    refId: String(notice._id),
                }));
            }
            if (channels.msg) {
                channelResults.push(await dispatchEngagementMessage({
                    kind: "customer-notice",
                    channel: "MSG",
                    recipient: person.name,
                    email: person.email,
                    phone: person.mobile,
                    message: text,
                    refId: String(notice._id),
                }));
            }
            const best = channelResults.find((item) => item.status === "Sent") || channelResults[0] || {};
            results.push({ ...person, ...best, channelResults });
        }

        notice.sendChannel = channel;
        notice.lastSentAt = new Date();
        notice.lastSendResult = `Processed ${results.length} recipient(s)`;
        await notice.save();

        res.status(200).send({
            success: true,
            message: notice.lastSendResult,
            results,
            notice,
        });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to send notice" });
    }
};

export const runNoticeAutomation = async () => {
    const settings = await getOrCreateEngagementSettings();
    if (!settings.noticeAutoSend) return { ran: false, count: 0 };
    const today = new Date().toISOString().slice(0, 10);
    const notices = await CustomerNotice.find({ sendMode: "Automation" });
    let count = 0;
    for (const notice of notices) {
        const due = (notice.templates || []).some((item) => item.selected && item.date === today);
        const alreadySentToday = notice.lastSentAt && notice.lastSentAt.toISOString().slice(0, 10) === today;
        if (!due || alreadySentToday) continue;
        const fakeReq = { params: { id: notice._id }, body: { sendChannel: notice.sendChannel || "WhatsApp" } };
        const fakeRes = {
            status() {
                return this;
            },
            send() {
                return this;
            },
        };
        await sendCustomerNotice(fakeReq, fakeRes);
        count += 1;
    }
    return { ran: true, count };
};
