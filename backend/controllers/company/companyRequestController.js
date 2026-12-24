import companyModel from "../../models/companyModel.js";
import companyRequestModel from "../../models/companyRequestModel.js";
import userModel from "../../models/userModel.js";
import {
    companyHasActiveUser,
    findUserContactIndex,
    isActiveContactStatus,
    snapshotCompanyDetails,
    snapshotUserDetails,
} from "../../utils/companyMemberUtil.js";

const CONTACT_STATUSES = ["Active", "Exiting", "Exited"];

const sanitizeRequestedChanges = (body = {}) => {
    const payload = {};
    const stringFields = [
        "companyName",
        "billingAddress",
        "city",
        "state",
        "pincode",
        "gstNo",
        "invoiceType",
        "customerType",
        "customerComplaint",
    ];

    stringFields.forEach((field) => {
        if (body[field] !== undefined) {
            payload[field] = String(body[field] || "").trim();
        }
    });

    if (Array.isArray(body.serviceDeliveryAddresses)) {
        payload.serviceDeliveryAddresses = body.serviceDeliveryAddresses
            .filter((addr) => addr && String(addr.address || "").trim() && String(addr.pincode || "").trim())
            .map((addr) => ({
                address: String(addr.address).trim(),
                pincode: String(addr.pincode).trim(),
            }));
    }

    if (Array.isArray(body.contactPersons)) {
        payload.contactPersons = body.contactPersons
            .filter((person) => person && String(person.name || "").trim() && String(person.mobile || "").trim())
            .map((person) => ({
                name: String(person.name).trim(),
                mobile: String(person.mobile).trim(),
                email: String(person.email || "").trim(),
                designation: String(person.designation || "").trim(),
                dob: String(person.dob || "").trim(),
                canReceiveCreditOtp: Boolean(person.canReceiveCreditOtp),
                status: CONTACT_STATUSES.includes(person.status) ? person.status : "Active",
            }));
    }

    return payload;
};

const mergeContactStatuses = (incoming = [], existing = []) =>
    incoming.map((person) => {
        const previous = existing.find(
            (item) =>
                String(item.mobile || "").trim() === String(person.mobile || "").trim() ||
                String(item.email || "").trim().toLowerCase() === String(person.email || "").trim().toLowerCase()
        );
        return {
            ...person,
            status: CONTACT_STATUSES.includes(person.status)
                ? person.status
                : previous?.status || "Active",
            exitedAt: person.exitedAt || previous?.exitedAt || null,
            canReceiveCreditOtp:
                person.canReceiveCreditOtp !== undefined
                    ? Boolean(person.canReceiveCreditOtp)
                    : Boolean(previous?.canReceiveCreditOtp),
        };
    });

const loadMemberCompany = async (companyId, user) => {
    const company = await companyModel.findById(companyId);
    if (!company) {
        return { error: { status: 404, message: "Company not found" } };
    }
    if (!companyHasActiveUser(company, user)) {
        return { error: { status: 403, message: "You are not an active member of this company" } };
    }
    return { company };
};

export const getMyCompanies = async (req, res) => {
    try {
        const user = req.user;
        const phone = String(user?.phone || "").replace(/\D/g, "");
        const email = String(user?.email || "").trim();
        const query = { $or: [] };

        if (phone) {
            const escaped = phone.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const last8 = phone.slice(-8).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            query.$or.push(
                { "contactPersons.mobile": phone },
                { "contactPersons.mobile": { $regex: `${escaped}$` } }
            );
            if (last8.length === 8) {
                query.$or.push({ "contactPersons.mobile": { $regex: `${last8}$` } });
            }
        }
        if (email) {
            query.$or.push({
                "contactPersons.email": new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
            });
        }
        if (!query.$or.length) {
            return res.status(200).send({ success: true, companies: [] });
        }

        const companies = await companyModel.find(query).lean();
        const matched = companies.filter((company) => companyHasActiveUser(company, user));

        const pendingRequests = await companyRequestModel
            .find({
                userId: user._id,
                status: "Pending",
                requestType: "company_change",
            })
            .select("companyId")
            .lean();
        const pendingCompanyIds = new Set(pendingRequests.map((item) => String(item.companyId)));

        res.status(200).send({
            success: true,
            companies: matched.map((company) => ({
                ...company,
                hasPendingChangeRequest: pendingCompanyIds.has(String(company._id)),
            })),
        });
    } catch (error) {
        console.error("Error fetching my companies:", error);
        res.status(500).send({
            success: false,
            message: "Error fetching companies",
            error,
        });
    }
};

export const exitCompany = async (req, res) => {
    try {
        const { companyId } = req.params;
        const { company, error } = await loadMemberCompany(companyId, req.user);
        if (error) {
            return res.status(error.status).send({ success: false, message: error.message });
        }

        const contactIndex = findUserContactIndex(company.contactPersons, req.user);
        if (contactIndex < 0) {
            return res.status(403).send({
                success: false,
                message: "You are not linked to this company",
            });
        }

        const contact = company.contactPersons[contactIndex];
        if (!isActiveContactStatus(contact.status)) {
            return res.status(400).send({
                success: false,
                message: "You have already exited this company",
            });
        }

        company.contactPersons[contactIndex].status = "Exiting";
        company.contactPersons[contactIndex].exitedAt = new Date();
        company.markModified("contactPersons");
        await company.save();

        const request = await companyRequestModel.create({
            requestType: "exit",
            status: "Pending",
            comment: String(req.body?.comment || "").trim(),
            userId: req.user._id,
            userDetails: snapshotUserDetails(req.user),
            companyId: company._id,
            companyDetails: snapshotCompanyDetails(company),
            requestedChanges: {},
            contactStatus: "Exiting",
        });

        res.status(200).send({
            success: true,
            message: "You have exited this company. Your status is now Exiting for this company only.",
            request,
            company,
        });
    } catch (error) {
        console.error("Error exiting company:", error);
        res.status(500).send({
            success: false,
            message: "Error exiting company",
            error,
        });
    }
};

export const createCompanyChangeRequest = async (req, res) => {
    try {
        const { companyId } = req.params;
        const comment = String(req.body?.comment || "").trim();
        if (!comment) {
            return res.status(400).send({
                success: false,
                message: "Comment is required",
            });
        }

        const { company, error } = await loadMemberCompany(companyId, req.user);
        if (error) {
            return res.status(error.status).send({ success: false, message: error.message });
        }

        const existingPending = await companyRequestModel.findOne({
            userId: req.user._id,
            companyId: company._id,
            requestType: "company_change",
            status: "Pending",
        });
        if (existingPending) {
            return res.status(400).send({
                success: false,
                message: "A pending change request already exists for this company",
            });
        }

        const requestedChanges = sanitizeRequestedChanges(req.body?.requestedChanges || req.body);
        delete requestedChanges.comment;

        if (!requestedChanges.companyName && !Object.keys(requestedChanges).length) {
            return res.status(400).send({
                success: false,
                message: "Please provide the company details you want to change",
            });
        }

        const request = await companyRequestModel.create({
            requestType: "company_change",
            status: "Pending",
            comment,
            userId: req.user._id,
            userDetails: snapshotUserDetails(req.user),
            companyId: company._id,
            companyDetails: snapshotCompanyDetails(company),
            requestedChanges,
        });

        res.status(201).send({
            success: true,
            message: "Company change request sent to admin",
            request,
        });
    } catch (error) {
        console.error("Error creating company change request:", error);
        res.status(500).send({
            success: false,
            message: "Error creating company change request",
            error,
        });
    }
};

export const getMyCompanyRequests = async (req, res) => {
    try {
        const requests = await companyRequestModel
            .find({ userId: req.user._id })
            .sort({ createdAt: -1 })
            .lean();

        res.status(200).send({
            success: true,
            requests,
        });
    } catch (error) {
        console.error("Error fetching my company requests:", error);
        res.status(500).send({
            success: false,
            message: "Error fetching requests",
            error,
        });
    }
};

export const getAllCompanyRequests = async (req, res) => {
    try {
        const { status = "", requestType = "", search = "" } = req.query;
        const filter = {};
        if (status) filter.status = status;
        if (requestType) filter.requestType = requestType;

        let requests = await companyRequestModel
            .find(filter)
            .populate("userId", "name email phone role")
            .populate("companyId", "companyName gstNo city state pincode billingAddress contactPersons")
            .sort({ createdAt: -1 })
            .lean();

        if (search) {
            const term = String(search).trim().toLowerCase();
            requests = requests.filter((item) => {
                const userName = item.userDetails?.name || item.userId?.name || "";
                const userEmail = item.userDetails?.email || item.userId?.email || "";
                const userPhone = item.userDetails?.phone || item.userId?.phone || "";
                const companyName = item.companyDetails?.companyName || item.companyId?.companyName || "";
                return [userName, userEmail, userPhone, companyName, item.comment]
                    .join(" ")
                    .toLowerCase()
                    .includes(term);
            });
        }

        res.status(200).send({
            success: true,
            requests,
            totalCount: requests.length,
        });
    } catch (error) {
        console.error("Error fetching company requests:", error);
        res.status(500).send({
            success: false,
            message: "Error fetching requests",
            error,
        });
    }
};

const applyCompanyChanges = async (company, requestedChanges = {}) => {
    const updates = { ...requestedChanges };
    if (Array.isArray(updates.contactPersons)) {
        updates.contactPersons = mergeContactStatuses(
            updates.contactPersons,
            company.contactPersons || []
        );
    }

    Object.assign(company, updates);
    if (updates.contactPersons) company.markModified("contactPersons");
    if (updates.serviceDeliveryAddresses) company.markModified("serviceDeliveryAddresses");
    await company.save();
    return company;
};

export const approveCompanyRequest = async (req, res) => {
    try {
        const request = await companyRequestModel.findById(req.params.id);
        if (!request) {
            return res.status(404).send({ success: false, message: "Request not found" });
        }
        if (request.status !== "Pending") {
            return res.status(400).send({
                success: false,
                message: "Only pending requests can be approved",
            });
        }

        const company = await companyModel.findById(request.companyId);
        if (!company) {
            return res.status(404).send({ success: false, message: "Company not found" });
        }

        if (request.requestType === "company_change") {
            await applyCompanyChanges(company, request.requestedChanges || {});
            request.status = "Approved";
        } else if (request.requestType === "exit") {
            const user = await userModel.findById(request.userId);
            const contactIndex = findUserContactIndex(company.contactPersons, user || request.userDetails);
            if (contactIndex >= 0) {
                company.contactPersons[contactIndex].status = "Exited";
                company.contactPersons[contactIndex].exitedAt = company.contactPersons[contactIndex].exitedAt || new Date();
                company.markModified("contactPersons");
                await company.save();
            }
            request.status = "Completed";
            request.contactStatus = "Exited";
        }

        request.reviewedBy = req.user._id;
        request.reviewedAt = new Date();
        request.adminNote = String(req.body?.adminNote || "").trim();
        await request.save();

        res.status(200).send({
            success: true,
            message: request.requestType === "exit" ? "Exit marked as completed" : "Company details updated",
            request,
            company,
        });
    } catch (error) {
        console.error("Error approving company request:", error);
        res.status(500).send({
            success: false,
            message: "Error approving request",
            error,
        });
    }
};

export const rejectCompanyRequest = async (req, res) => {
    try {
        const request = await companyRequestModel.findById(req.params.id);
        if (!request) {
            return res.status(404).send({ success: false, message: "Request not found" });
        }
        if (request.status !== "Pending") {
            return res.status(400).send({
                success: false,
                message: "Only pending requests can be rejected",
            });
        }

        if (request.requestType === "exit") {
            const company = await companyModel.findById(request.companyId);
            const user = await userModel.findById(request.userId);
            if (company) {
                const contactIndex = findUserContactIndex(company.contactPersons, user || request.userDetails);
                if (contactIndex >= 0) {
                    company.contactPersons[contactIndex].status = "Active";
                    company.contactPersons[contactIndex].exitedAt = null;
                    company.markModified("contactPersons");
                    await company.save();
                }
            }
            request.contactStatus = "Active";
        }

        request.status = "Rejected";
        request.reviewedBy = req.user._id;
        request.reviewedAt = new Date();
        request.adminNote = String(req.body?.adminNote || "").trim();
        await request.save();

        res.status(200).send({
            success: true,
            message: request.requestType === "exit"
                ? "Exit request rejected and company membership restored"
                : "Company change request rejected",
            request,
        });
    } catch (error) {
        console.error("Error rejecting company request:", error);
        res.status(500).send({
            success: false,
            message: "Error rejecting request",
            error,
        });
    }
};
