import Company from "../../models/companyModel.js";
import QrComplaint from "../../models/qrComplaintModel.js";
import User from "../../models/userModel.js";
import { digitsOnly, dispatchEngagementMessage, getOrCreateEngagementSettings } from "../../utils/engagementHelpers.js";
import { findUserInvolvedCompanies, findUserInvolvedCompanyIds, userIsInvolvedWithCompany } from "../../utils/companyMemberUtil.js";

const CATEGORIES = ["Printer & Toner", "Computer Service", "AC", "CCTV & Network"];

const publicCompany = (company) => ({
    _id: company._id,
    companyName: company.companyName,
    city: company.city,
    contactPersons: (company.contactPersons || []).map((person) => ({
        name: person.name,
        mobile: person.mobile,
        email: person.email,
        designation: person.designation,
    })),
});

export const listQrCompanies = async (req, res) => {
    try {
        const search = String(req.query.search || "").trim();
        const companies = await findUserInvolvedCompanies(req.user, { search, limit: 200 });
        res.status(200).send({
            success: true,
            companies: companies.map(publicCompany),
        });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to load companies" });
    }
};

export const getQrCompany = async (req, res) => {
    try {
        const company = await Company.findById(req.params.companyId).select("companyName city contactPersons");
        if (!company) {
            return res.status(404).send({ success: false, message: "Company not found" });
        }
        res.status(200).send({ success: true, company: publicCompany(company) });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to load company" });
    }
};

export const lookupQrCustomer = async (req, res) => {
    try {
        const mobile = digitsOnly(req.query.mobile);
        const companyId = req.query.companyId;
        if (mobile.length !== 10) {
            return res.status(400).send({ success: false, message: "Enter a 10 digit mobile number" });
        }
        const query = { mobile };
        if (companyId) query.companyId = companyId;
        const previous = await QrComplaint.findOne(query).sort({ createdAt: -1 });
        let contact = null;
        if (companyId) {
            const company = await Company.findById(companyId);
            contact = (company?.contactPersons || []).find((person) => digitsOnly(person.mobile) === mobile) || null;
        }
        const returning = Boolean(previous);
        res.status(200).send({
            success: true,
            returning,
            details: returning
                ? {
                      name: previous.name,
                      mobile: previous.mobile,
                      mailId: previous.mailId,
                      department: previous.department,
                      productDetails: previous.productDetails,
                      companyName: previous.companyName,
                      companyId: previous.companyId,
                  }
                : contact
                  ? {
                        name: contact.name,
                        mobile: digitsOnly(contact.mobile),
                        mailId: contact.email || "",
                        department: contact.designation || "",
                    }
                  : null,
        });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Lookup failed" });
    }
};

export const createQrComplaint = async (req, res) => {
    try {
        const body = req.body || {};
        const mobile = digitsOnly(body.mobile);
        if (!CATEGORIES.includes(body.category)) {
            return res.status(400).send({ success: false, message: "Select a valid category" });
        }
        if (mobile.length !== 10) {
            return res.status(400).send({ success: false, message: "Enter a 10 digit mobile number" });
        }

        let company = null;
        if (body.companyId) company = await Company.findById(body.companyId);

        const customerKind = ["New", "Existing", "OneTime"].includes(body.customerKind) ? body.customerKind : "New";
        let previous = null;
        if (customerKind === "Existing") {
            previous = await QrComplaint.findOne({
                mobile,
                ...(company ? { companyId: company._id } : {}),
            }).sort({ createdAt: -1 });
        }

        const payload = {
            companyId: company?._id || null,
            companyName: company?.companyName || String(body.companyName || "Corpculture").trim(),
            customerKind,
            category: body.category,
            name: String(body.name || previous?.name || "").trim(),
            mobile,
            mailId: String(body.mailId || previous?.mailId || "").trim(),
            complaintBox: String(body.complaintBox || "").trim(),
            errorImageUrl: String(body.errorImageUrl || "").trim(),
            department: String(body.department || previous?.department || "").trim(),
            productDetails: String(body.productDetails || previous?.productDetails || "").trim(),
            otherAddOnBoxes: String(body.otherAddOnBoxes || "").trim(),
            tokenPerson: String(body.tokenPerson || "").trim(),
            callLoggedPerson: String(body.name || previous?.name || "").trim(),
            contactPerson: String(body.contactPerson || body.name || previous?.name || "").trim(),
            phone: mobile,
            locationDetails: String(body.locationDetails || company?.city || "").trim(),
            modeOfService: "IT",
            complaintStatus: "Open",
        };

        if (!payload.name || !payload.mailId) {
            return res.status(400).send({
                success: false,
                message: previous
                    ? "Saved details are incomplete. Please enter name and mail ID."
                    : "Name and mail ID are required",
            });
        }

        const complaint = await QrComplaint.create(payload);
        try {
            const settings = await getOrCreateEngagementSettings();
            const it = settings.departmentContacts?.IT || {};
            if (it.phone || it.email) {
                const message = [
                    `New QR complaint for ${complaint.companyName}`,
                    `Customer: ${complaint.name}`,
                    `Mobile: ${complaint.mobile}`,
                    `Category: ${complaint.category}`,
                    `Complaint: ${complaint.complaintBox}`,
                    complaint.errorImageUrl ? `Error file: ${complaint.errorImageUrl}` : "",
                ].filter(Boolean).join("\n");
                await dispatchEngagementMessage({
                    kind: "qr-complaint",
                    channel: it.email ? "Mail" : "WhatsApp",
                    recipient: it.name || "IT Department",
                    email: it.email,
                    phone: it.phone,
                    message,
                    refId: String(complaint._id),
                });
            }
        } catch {
            // Complaint is stored even if IT notification is not configured.
        }
        res.status(201).send({ success: true, message: "Complaint submitted to IT Department", complaint });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to submit complaint" });
    }
};

export const customerEditQrComplaint = async (req, res) => {
    try {
        const mobile = digitsOnly(req.body.mobile);
        const complaint = await QrComplaint.findById(req.params.id);
        if (!complaint) return res.status(404).send({ success: false, message: "Complaint not found" });
        if (digitsOnly(complaint.mobile) !== mobile) {
            return res.status(403).send({ success: false, message: "Mobile number does not match" });
        }
        if (req.user && complaint.companyId) {
            const allowed = await userIsInvolvedWithCompany(req.user, complaint.companyId);
            if (!allowed) {
                return res.status(403).send({ success: false, message: "This complaint is not linked to your companies" });
            }
        }
        const fields = ["complaintBox", "errorImageUrl", "department", "productDetails", "otherAddOnBoxes", "name", "mailId"];
        fields.forEach((field) => {
            if (req.body[field] !== undefined) complaint[field] = String(req.body[field] || "").trim();
        });
        complaint.customerEdited = true;
        complaint.customerEditedAt = new Date();
        if (req.body.contactPerson !== undefined) complaint.contactPerson = String(req.body.contactPerson || "").trim();
        await complaint.save();
        res.status(200).send({ success: true, message: "Complaint updated", complaint });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to update complaint" });
    }
};

export const listCustomerQrComplaints = async (req, res) => {
    try {
        const mobile = digitsOnly(req.query.mobile);
        if (mobile.length !== 10) {
            return res.status(400).send({ success: false, message: "Enter a 10 digit mobile number" });
        }
        const findQuery = { mobile };
        if (req.query.companyId) findQuery.companyId = req.query.companyId;
        if (req.user) {
            const involvedIds = await findUserInvolvedCompanyIds(req.user);
            if (req.query.companyId) {
                const requestedId = String(req.query.companyId);
                if (!involvedIds.some((id) => String(id) === requestedId)) {
                    return res.status(200).send({ success: true, complaints: [] });
                }
            } else {
                findQuery.$or = [
                    { companyId: { $in: involvedIds } },
                    { companyId: null },
                ];
            }
        }
        const complaints = await QrComplaint.find(findQuery).sort({ createdAt: -1 });
        res.status(200).send({ success: true, complaints });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to load complaints" });
    }
};

export const listQrComplaints = async (req, res) => {
    try {
        const {
            fromDate,
            toDate,
            company,
            tokenPerson,
            mobile,
            complaintStatus,
            itReport,
            productDetails,
            search,
        } = req.query;
        const findQuery = {};
        if (company) findQuery.companyName = { $regex: company, $options: "i" };
        if (tokenPerson) findQuery.tokenPerson = { $regex: tokenPerson, $options: "i" };
        if (mobile) findQuery.mobile = { $regex: digitsOnly(mobile) || mobile, $options: "i" };
        if (complaintStatus) findQuery.complaintStatus = complaintStatus;
        if (itReport) findQuery.itReport = { $regex: itReport, $options: "i" };
        if (productDetails) findQuery.productDetails = { $regex: productDetails, $options: "i" };
        if (search) {
            findQuery.$or = [
                { companyName: { $regex: search, $options: "i" } },
                { name: { $regex: search, $options: "i" } },
                { mobile: { $regex: search, $options: "i" } },
                { complaintBox: { $regex: search, $options: "i" } },
            ];
        }
        if (fromDate || toDate) {
            findQuery.createdAt = {};
            if (fromDate) findQuery.createdAt.$gte = new Date(fromDate);
            if (toDate) {
                const end = new Date(toDate);
                end.setHours(23, 59, 59, 999);
                findQuery.createdAt.$lte = end;
            }
        }
        const complaints = await QrComplaint.find(findQuery).sort({ createdAt: -1 });
        res.status(200).send({ success: true, complaints });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to load complaints" });
    }
};

export const updateQrComplaint = async (req, res) => {
    try {
        const complaint = await QrComplaint.findById(req.params.id);
        if (!complaint) return res.status(404).send({ success: false, message: "Complaint not found" });
        const fields = [
            "tokenPerson",
            "callLoggedPerson",
            "itReport",
            "complaintStatus",
            "modeOfService",
            "locationDetails",
            "department",
            "productDetails",
            "otherAddOnBoxes",
            "complaintBox",
            "errorImageUrl",
            "name",
            "mailId",
            "phone",
            "sent",
            "sentNote",
            "companyName",
            "contactPerson",
            "category",
            "mobile",
        ];
        fields.forEach((field) => {
            if (req.body[field] !== undefined) complaint[field] = req.body[field];
        });
        await complaint.save();
        res.status(200).send({ success: true, message: "Complaint updated", complaint });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to update complaint" });
    }
};

export const sendQrComplaint = async (req, res) => {
    try {
        const complaint = await QrComplaint.findById(req.params.id);
        if (!complaint) return res.status(404).send({ success: false, message: "Complaint not found" });

        const mode = ["Purchase", "IT", "Accounts", "Other"].includes(req.body.modeOfService)
            ? req.body.modeOfService
            : complaint.modeOfService || "IT";
        complaint.modeOfService = mode;
        ["companyName", "contactPerson", "locationDetails", "department", "phone", "complaintBox", "mailId", "errorImageUrl", "tokenPerson"].forEach((field) => {
            if (req.body[field] !== undefined) complaint[field] = String(req.body[field] || "").trim();
        });

        const settings = await getOrCreateEngagementSettings();
        const department = settings.departmentContacts?.[mode] || {};
        const admin = await User.findOne({ role: 1 }).select("name email phone");
        const phone = department.phone || admin?.phone || "";
        const email = department.email || admin?.email || "";
        const message = [
            `QR complaint for ${complaint.companyName}`,
            `Mode of Service: ${mode}`,
            `Contact Person: ${complaint.contactPerson || complaint.name}`,
            `Location: ${complaint.locationDetails || "-"}`,
            `Department: ${complaint.department || "-"}`,
            `Phone: ${complaint.phone || complaint.mobile}`,
            `Email: ${complaint.mailId}`,
            `Complaint: ${complaint.complaintBox}`,
            `Token Person: ${complaint.tokenPerson || "-"}`,
            complaint.errorImageUrl ? `Error file: ${complaint.errorImageUrl}` : "",
        ]
            .filter(Boolean)
            .join("\n");

        const channel = req.body.sendChannel || (email ? "Mail" : phone ? "WhatsApp" : "SMS");
        const result = await dispatchEngagementMessage({
            kind: "qr-complaint",
            channel,
            recipient: department.name || mode,
            email,
            phone,
            message,
            refId: String(complaint._id),
        });

        complaint.sent = result.status === "Sent" || result.status === "Ready";
        complaint.sentAt = new Date();
        complaint.sentChannel = channel;
        complaint.sentStatus = result.status;
        complaint.sentNote = String(req.body.sentNote || `Sent to ${mode}: ${result.detail}`);
        await complaint.save();
        res.status(200).send({
            success: true,
            message: result.status === "Sent" ? `Complaint sent to ${mode}` : `Complaint prepared for ${mode}`,
            complaint,
            result,
        });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to send complaint" });
    }
};
