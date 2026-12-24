import Company from "../../models/companyModel.js";
import QrComplaint from "../../models/qrComplaintModel.js";
import ServiceModel from "../../models/serviceModel.js";
import User from "../../models/userModel.js";
import VideoCase from "../../models/videoCaseModel.js";
import { tryAutoAssignNewServiceEnquiry } from "../../utils/tryAutoAssignNewEnquiry.js";
import { digitsOnly, getOrCreateEngagementSettings } from "../../utils/engagementHelpers.js";
import { findUserInvolvedCompanyIds, userIsInvolvedWithCompany } from "../../utils/companyMemberUtil.js";
import { computeCompanyCreditSummary, recordCreditUsed } from "../../utils/companyCreditUtil.js";
import { isAllowedFrontendOrigin } from "../../utils/allowedOrigins.js";
import {
    createHdfcSession,
    getHdfcOrderDualInquiry,
    isHdfcOrderPaid,
    makeHdfcCustomerId,
    makeHdfcOrderId,
    sessionPaymentUrl,
} from "../../utils/hdfcSmartGateway.js";

const PAYMENT_METHODS = ["UPI or QR", "Netbanking", "Cheque", "Debit or Credit Cards", "Corpculture Credit"];

const remainingFor = (videoCase) => {
    if (videoCase.remainingPaymentStatus === "Paid") return 0;
    if (videoCase.workCompleted !== "No") return Number(videoCase.remainingCharge || 0);
    const visit = Number(videoCase.engineerVisitCharge || 0);
    const paid = videoCase.paymentStatus === "Paid" ? Number(videoCase.videoCharge || 0) : 0;
    return Math.max(visit - paid, 0);
};

const resolveCompany = async (videoCase, companyName) => {
    if (videoCase.companyId) return Company.findById(videoCase.companyId);
    const name = String(companyName || videoCase.companyName || "").trim();
    if (name) {
        const byName = await Company.findOne({ companyName: { $regex: `^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, $options: "i" } });
        if (byName) return byName;
    }
    const byMobile = await Company.findOne({ "contactPersons.mobile": { $regex: digitsOnly(videoCase.mobile) } });
    if (byMobile) return byMobile;
    const complaint = await QrComplaint.findOne({ mobile: digitsOnly(videoCase.mobile) }).sort({ createdAt: -1 });
    if (complaint?.companyId) return Company.findById(complaint.companyId);
    return null;
};

const resolveReturnUrl = (frontendURL) => {
    const fallback = "https://corpculture.in/video-payment-return";
    const raw = String(frontendURL || "").trim();
    if (!raw) return fallback;
    try {
        const origin = new URL(raw).origin;
        if (/localhost|127\.0\.0\.1/i.test(origin)) return fallback;
        if (isAllowedFrontendOrigin(origin)) return `${origin}/video-payment-return`;
    } catch {
        return fallback;
    }
    return fallback;
};

const applyPaid = async (videoCase, kind, method) => {
    if (kind === "remaining") {
        videoCase.remainingPaymentStatus = "Paid";
        videoCase.remainingPaymentMethod = method || videoCase.remainingPaymentMethod;
        videoCase.remainingCharge = 0;
    } else {
        videoCase.paymentStatus = "Paid";
        videoCase.paymentMethod = method || videoCase.paymentMethod;
        videoCase.remainingCharge = remainingFor({ ...videoCase.toObject(), paymentStatus: "Paid" });
    }
    await videoCase.save();
};

export const getPublicVideoSettings = async (_req, res) => {
    try {
        const settings = await getOrCreateEngagementSettings();
        res.status(200).send({
            success: true,
            settings: {
                videoUploadEnabled: settings.videoUploadEnabled,
                videoChargesEnabled: settings.videoChargesEnabled,
                defaultVideoCharge: settings.defaultVideoCharge,
                engineerVisitCharge: settings.engineerVisitCharge,
                serviceCharge: settings.serviceCharge,
                videoCreditOptionEnabled: settings.videoCreditOptionEnabled,
            },
        });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to load video settings" });
    }
};

export const createVideoCase = async (req, res) => {
    try {
        const settings = await getOrCreateEngagementSettings();
        if (!settings.videoUploadEnabled) {
            return res.status(403).send({ success: false, message: "Video upload is turned off" });
        }
        const mobile = digitsOnly(req.body.mobile);
        if (mobile.length !== 10) {
            return res.status(400).send({ success: false, message: "Enter a 10 digit mobile number" });
        }
        let company = null;
        if (req.body.companyId) {
            company = await Company.findById(req.body.companyId);
            if (req.user && company && !(await userIsInvolvedWithCompany(req.user, company._id))) {
                return res.status(403).send({ success: false, message: "Select a company linked to your login" });
            }
        }
        const paymentRequired = Boolean(settings.videoChargesEnabled) && req.body.paymentRequired !== false;
        const videoCharge = paymentRequired ? Number(req.body.videoCharge ?? settings.defaultVideoCharge) : 0;
        const videoCase = await VideoCase.create({
            companyId: company?._id || null,
            companyName: company?.companyName || String(req.body.companyName || "").trim(),
            customerName: String(req.body.customerName || "").trim(),
            mobile,
            email: String(req.body.email || "").trim(),
            productType: req.body.productType,
            model: String(req.body.model || "").trim(),
            problemSubject: String(req.body.problemSubject || "").trim(),
            videoUrl: String(req.body.videoUrl || "").trim(),
            paymentRequired,
            videoCharge,
            paymentStatus: paymentRequired ? "Pending" : "Not Required",
            remainingPaymentStatus: "Not Required",
            engineerVisitCharge: settings.engineerVisitCharge,
            serviceCharge: settings.serviceCharge,
            remainingCharge: settings.engineerVisitCharge,
            status: "Uploaded",
        });
        res.status(201).send({ success: true, videoCase });
    } catch (error) {
        res.status(400).send({ success: false, message: error.message || "Failed to upload video case" });
    }
};

export const listVideoCasesByMobile = async (req, res) => {
    try {
        const mobile = digitsOnly(req.params.mobile);
        const findQuery = { mobile };
        if (req.user) {
            const involvedIds = await findUserInvolvedCompanyIds(req.user);
            findQuery.$or = [{ companyId: { $in: involvedIds } }, { companyId: null }];
        }
        const cases = await VideoCase.find(findQuery).sort({ createdAt: -1 });
        res.status(200).send({ success: true, cases });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to load video cases" });
    }
};

export const listVideoCasesByCompany = async (req, res) => {
    try {
        const company = await Company.findById(req.params.companyId).select("companyName contactPersons");
        if (!company) return res.status(404).send({ success: false, message: "Company not found" });
        if (!(await userIsInvolvedWithCompany(req.user, company._id))) {
            return res.status(403).send({ success: false, message: "Select a company linked to your login" });
        }
        const mobiles = (company.contactPersons || []).map((person) => digitsOnly(person.mobile)).filter((item) => item.length === 10);
        const cases = await VideoCase.find({
            $or: [{ companyId: company._id }, { mobile: { $in: mobiles } }, { companyName: company.companyName }],
        }).sort({ createdAt: -1 });
        res.status(200).send({
            success: true,
            company: {
                _id: company._id,
                companyName: company.companyName,
                contactPersons: company.contactPersons || [],
            },
            cases,
        });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to load company video cases" });
    }
};

export const customerEditVideoCase = async (req, res) => {
    try {
        const videoCase = await VideoCase.findById(req.params.id);
        if (!videoCase) return res.status(404).send({ success: false, message: "Video case not found" });
        if (digitsOnly(req.body.mobile) !== digitsOnly(videoCase.mobile)) {
            return res.status(403).send({ success: false, message: "Mobile number does not match" });
        }
        if (req.user && videoCase.companyId) {
            const allowed = await userIsInvolvedWithCompany(req.user, videoCase.companyId);
            if (!allowed) {
                return res.status(403).send({ success: false, message: "This video case is not linked to your companies" });
            }
        }
        ["model", "problemSubject", "videoUrl", "productType", "customerName", "email", "companyName"].forEach((field) => {
            if (req.body[field] !== undefined) videoCase[field] = String(req.body[field] || "").trim();
        });
        videoCase.customerEdited = true;
        await videoCase.save();
        res.status(200).send({ success: true, message: "Video case updated", videoCase });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to update video case" });
    }
};

const startHdfcPayment = async ({ videoCase, amount, kind, method, frontendURL }) => {
    const hdfcOrderId = makeHdfcOrderId();
    const hdfcCustomerId = makeHdfcCustomerId(videoCase.mobile);
    const session = await createHdfcSession({
        orderId: hdfcOrderId,
        amount,
        customerId: hdfcCustomerId,
        customerEmail: videoCase.email || "noreply@corpculture.in",
        customerPhone: videoCase.mobile,
        firstName: videoCase.customerName || "Customer",
        lastName: ".",
        returnUrl: resolveReturnUrl(frontendURL),
        description: kind === "remaining" ? "Corpculture engineer visit remaining charge" : "Corpculture video service charge",
    });
    const paymentUrl = sessionPaymentUrl(session);
    videoCase.hdfcCustomerId = hdfcCustomerId;
    videoCase.paymentUrl = paymentUrl;
    if (kind === "remaining") {
        videoCase.remainingHdfcOrderId = hdfcOrderId;
        videoCase.remainingPaymentMethod = method;
        videoCase.remainingPaymentStatus = "Pending";
    } else {
        videoCase.videoHdfcOrderId = hdfcOrderId;
        videoCase.paymentMethod = method;
        videoCase.paymentStatus = "Pending";
    }
    await videoCase.save();
    return { paymentUrl, hdfcOrderId };
};

const payWithCredit = async (videoCase, amount, kind) => {
    const settings = await getOrCreateEngagementSettings();
    if (!settings.videoCreditOptionEnabled) {
        throw new Error("Corpculture Credit option is not set");
    }
    const company = await resolveCompany(videoCase);
    if (!company) {
        throw new Error("Corpculture Credit need to be set for this company");
    }
    const serviceSummary = await computeCompanyCreditSummary(company._id, { category: "Service" });
    const salesSummary = await computeCompanyCreditSummary(company._id, { category: "Sales" });
    const useService = serviceSummary.unlimited || serviceSummary.availableCredit >= amount;
    const summary = useService ? serviceSummary : salesSummary;
    const creditCategory = useService ? "Service" : "Sales";
    if (!summary.unlimited && amount > summary.availableCredit) {
        throw new Error(`Corpculture Credit need to be set. Available: ₹${summary.availableCredit}`);
    }
    const admin = await User.findOne({ role: 1 }).select("_id");
    await recordCreditUsed({
        companyId: company._id,
        amount,
        createdBy: admin?._id || company.userId,
        description: `Video ${kind} charge for ${videoCase.model}`,
        creditCategory,
    });
    videoCase.companyId = company._id;
    videoCase.companyName = company.companyName;
    videoCase.creditUsed = Number(videoCase.creditUsed || 0) + amount;
    await applyPaid(videoCase, kind, "Corpculture Credit");
};

export const payVideoCase = async (req, res) => {
    try {
        const videoCase = await VideoCase.findById(req.params.id);
        if (!videoCase) return res.status(404).send({ success: false, message: "Video case not found" });
        if (digitsOnly(req.body.mobile) !== digitsOnly(videoCase.mobile)) {
            return res.status(403).send({ success: false, message: "Mobile number does not match" });
        }
        const kind = req.body.kind === "remaining" ? "remaining" : "video";
        if (kind === "video" && !videoCase.paymentRequired) {
            videoCase.paymentStatus = "Not Required";
            await videoCase.save();
            return res.status(200).send({ success: true, videoCase });
        }
        if (kind === "remaining" && videoCase.workCompleted !== "No") {
            return res.status(400).send({ success: false, message: "Remaining charge is available after work is not completed" });
        }
        const amount = kind === "remaining" ? remainingFor(videoCase) : Number(videoCase.videoCharge || 0);
        if (amount <= 0) {
            await applyPaid(videoCase, kind, req.body.paymentMethod || "");
            return res.status(200).send({ success: true, videoCase });
        }
        const method = req.body.paymentMethod;
        if (!PAYMENT_METHODS.includes(method)) {
            return res.status(400).send({ success: false, message: "Select a payment method" });
        }

        if (method === "Cheque") {
            if (kind === "remaining") {
                videoCase.remainingPaymentMethod = method;
                videoCase.remainingChequeNumber = String(req.body.chequeNumber || "").trim();
                videoCase.remainingPaymentStatus = "Pending";
            } else {
                videoCase.paymentMethod = method;
                videoCase.chequeNumber = String(req.body.chequeNumber || "").trim();
                videoCase.paymentStatus = "Pending";
            }
            await videoCase.save();
            return res.status(200).send({ success: true, message: "Cheque submitted for confirmation", videoCase });
        }

        if (method === "Corpculture Credit") {
            await payWithCredit(videoCase, amount, kind);
            return res.status(200).send({ success: true, videoCase });
        }

        const started = await startHdfcPayment({
            videoCase,
            amount,
            kind,
            method,
            frontendURL: req.body.frontendURL,
        });
        res.status(200).send({
            success: true,
            videoCase,
            paymentUrl: started.paymentUrl,
            hdfcOrderId: started.hdfcOrderId,
        });
    } catch (error) {
        res.status(400).send({ success: false, message: error.message || "Payment update failed" });
    }
};

export const confirmVideoPayment = async (req, res) => {
    try {
        const hdfcOrderId = String(req.query.order_id || req.body.order_id || req.query.hdfcOrderId || "").trim();
        if (!hdfcOrderId) {
            return res.status(400).send({ success: false, message: "Payment order id is required" });
        }
        const videoCase = await VideoCase.findOne({
            $or: [{ videoHdfcOrderId: hdfcOrderId }, { remainingHdfcOrderId: hdfcOrderId }],
        });
        if (!videoCase) return res.status(404).send({ success: false, message: "Video payment not found" });
        const kind = videoCase.remainingHdfcOrderId === hdfcOrderId ? "remaining" : "video";
        const inquiry = await getHdfcOrderDualInquiry(hdfcOrderId, videoCase.hdfcCustomerId);
        const order = inquiry.order || inquiry.second;
        if (isHdfcOrderPaid(order)) {
            await applyPaid(videoCase, kind, kind === "remaining" ? videoCase.remainingPaymentMethod : videoCase.paymentMethod);
            return res.status(200).send({ success: true, paid: true, videoCase, kind });
        }
        res.status(200).send({
            success: true,
            paid: false,
            status: order?.status || "PENDING",
            videoCase,
            kind,
        });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Payment confirmation failed" });
    }
};

export const listVideoCases = async (req, res) => {
    try {
        const findQuery = {};
        if (req.query.engineerLevel) findQuery.engineerLevel = req.query.engineerLevel;
        if (req.query.status) findQuery.status = req.query.status;
        if (req.query.productType) findQuery.productType = req.query.productType;
        if (req.query.company) findQuery.companyName = { $regex: req.query.company, $options: "i" };
        const cases = await VideoCase.find(findQuery).sort({ createdAt: -1 });
        res.status(200).send({ success: true, cases });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to load video cases" });
    }
};

export const updateVideoCase = async (req, res) => {
    try {
        const videoCase = await VideoCase.findById(req.params.id);
        if (!videoCase) return res.status(404).send({ success: false, message: "Video case not found" });
        const fields = [
            "model",
            "problemSubject",
            "videoUrl",
            "paymentRequired",
            "videoCharge",
            "paymentStatus",
            "paymentMethod",
            "chequeNumber",
            "remainingPaymentStatus",
            "workCompleted",
            "engineerId",
            "engineerName",
            "engineerLevel",
            "status",
            "engineerVisitCharge",
            "serviceCharge",
            "productType",
            "customerName",
            "email",
            "companyName",
        ];
        fields.forEach((field) => {
            if (req.body[field] !== undefined) videoCase[field] = req.body[field];
        });
        if (req.body.paymentRequired === false) videoCase.paymentStatus = "Not Required";
        videoCase.remainingCharge = remainingFor(videoCase);

        if (videoCase.workCompleted === "Yes") {
            videoCase.status = "Completed";
            videoCase.remainingPaymentStatus = "Not Required";
            videoCase.remainingCharge = 0;
        } else if (videoCase.workCompleted === "No" && !videoCase.movedToServiceEnquiry) {
            const service = await ServiceModel.create({
                customerType: "New",
                phone: videoCase.mobile,
                companyName: videoCase.companyName || "Corpculture",
                complaint: `${videoCase.problemSubject} | Model ${videoCase.model}`,
                contactPerson: videoCase.customerName,
                email: videoCase.email || "noreply@corpculture.local",
                companyId: videoCase.companyId,
                serviceType: videoCase.productType,
                serviceTitle: videoCase.productType,
                serviceImage: videoCase.videoUrl,
                status: "Pending",
            });
            await tryAutoAssignNewServiceEnquiry(service);
            videoCase.movedToServiceEnquiry = true;
            videoCase.serviceEnquiryId = service._id;
            videoCase.status = "Service Enquiry";
            videoCase.remainingCharge = remainingFor(videoCase);
            videoCase.remainingPaymentStatus = videoCase.remainingCharge > 0 ? "Pending" : "Not Required";
        } else if (videoCase.workCompleted === "No") {
            videoCase.remainingCharge = remainingFor(videoCase);
            videoCase.remainingPaymentStatus = videoCase.remainingCharge > 0 ? videoCase.remainingPaymentStatus || "Pending" : "Not Required";
        } else if (videoCase.status === "Uploaded") {
            videoCase.status = "In Review";
        }

        await videoCase.save();
        res.status(200).send({ success: true, videoCase });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to update video case" });
    }
};
