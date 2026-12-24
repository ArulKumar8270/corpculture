import companyModel from "../../models/companyModel.js";
import ServiceInvoice from "../../models/serviceInvoiceModel.js"; // Import ServiceInvoice model
import Report from "../../models/reportModel.js"; // Import Report model
import RentalPaymentEntry from "../../models/rentalPaymentEntryModel.js"; // Import RentalPaymentEntry model
import { softDeleteById, restoreById, getTrashListQuery, withRecordStatus, TRASH_SUCCESS_MESSAGE, RESTORE_SUCCESS_MESSAGE } from "../../utils/softDelete.js";
import { notPaidRecordedInvoiceFilter } from "../../utils/invoiceSendStatusFilter.js";
import { isActiveContactStatus } from "../../utils/companyMemberUtil.js";

const sanitizeCompanyPayload = (body = {}) => {
    const payload = { ...body };
    if (Array.isArray(payload.serviceDeliveryAddresses)) {
        payload.serviceDeliveryAddresses = payload.serviceDeliveryAddresses.filter(
            (addr) => addr && String(addr.address || "").trim() && String(addr.pincode || "").trim()
        );
    }
    if (Array.isArray(payload.contactPersons)) {
        payload.contactPersons = payload.contactPersons
            .filter((person) => person && String(person.name || "").trim() && String(person.mobile || "").trim())
            .map((person) => ({
                name: String(person.name).trim(),
                mobile: String(person.mobile).trim(),
                email: String(person.email || "").trim(),
                designation: String(person.designation || "").trim(),
                dob: String(person.dob || "").trim(),
                canReceiveCreditOtp: Boolean(person.canReceiveCreditOtp),
                status: ["Active", "Exiting", "Exited"].includes(person.status) ? person.status : undefined,
                exitedAt: person.exitedAt || undefined,
            }));
    }
    return payload;
};

const companyValidationMessage = (error) => {
    if (error?.name === "ValidationError" && error.errors) {
        return Object.values(error.errors).map((e) => e.message).join(", ");
    }
    return error?.message || "Error in company creation";
};

// Create Company
export const createCompany = async (req, res) => {
    try {
        const payload = sanitizeCompanyPayload(req.body);
        const company = new companyModel(payload);
        await company.save();

        res.status(201).send({
            success: true,
            message: "Company request created successfully",
            company
        });
    } catch (error) {
        console.error("Error in company creation:", error);
        res.status(400).send({
            success: false,
            message: companyValidationMessage(error),
            error
        });
    }
};

// Get All Companies
export const getAllCompanies = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            search = '',
            skipCounts = '',
        } = req.query;

        const skipCountQueries =
            skipCounts === 'true' || skipCounts === '1' || String(skipCounts).toLowerCase() === 'yes';

        // Build query for search
        let findQuery = {};
        if (search) {
            findQuery = {
                $or: [
                    { companyName: { $regex: search, $options: 'i' } },
                    { pincode: { $regex: search, $options: 'i' } },
                    { gstNo: { $regex: search, $options: 'i' } },
                    { billingAddress: { $regex: search, $options: 'i' } },
                    { city: { $regex: search, $options: 'i' } },
                    { state: { $regex: search, $options: 'i' } },
                    { 'contactPersons.name': { $regex: search, $options: 'i' } },
                    { 'contactPersons.mobile': { $regex: search, $options: 'i' } },
                    { 'contactPersons.email': { $regex: search, $options: 'i' } },
                    { 'contactPersons.designation': { $regex: search, $options: 'i' } }
                ]
            };
        }

        // Calculate skip for pagination
        const skip = (parseInt(page) - 1) * parseInt(limit);

        const { filter, options } = getTrashListQuery(req, findQuery);

        // Get total count of documents matching the filters (before pagination)
        const totalCount = await companyModel.countDocuments(filter).setOptions(options);

        // Fetch companies with pagination
        const companies = await companyModel.find(filter)
            .setOptions(options)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(parseInt(limit))
            .lean(); // Use .lean() for better performance when adding properties

        if (skipCountQueries) {
            return res.status(200).send({
                success: true,
                companies: companies.map((c) => withRecordStatus(c)),
                totalCount,
                page: parseInt(page),
                limit: parseInt(limit),
                totalPages: Math.ceil(totalCount / parseInt(limit)),
            });
        }

        const companiesWithCounts = await Promise.all(companies.map(async (company) => {
            const [
                serviceInvoiceCount,
                serviceQuotationCount,
                serviceReportCount,
                rentalInvoiceCount,
                rentalQuotationCount,
                rentalReportCount
            ] = await Promise.all([
                ServiceInvoice.countDocuments(notPaidRecordedInvoiceFilter(company._id)),
                ServiceInvoice.countDocuments({ companyId: company._id, invoiceType: "quotation" }),
                Report.countDocuments({ company: company._id, reportType: "service" }),
                RentalPaymentEntry.countDocuments(notPaidRecordedInvoiceFilter(company._id)),
                RentalPaymentEntry.countDocuments({ companyId: company._id, invoiceType: "quotation" }),
                Report.countDocuments({ company: company._id, reportType: "rental" })
            ]);

            return withRecordStatus({
                ...company,
                serviceInvoiceCount,
                serviceQuotationCount,
                serviceReportCount,
                rentalInvoiceCount,
                rentalQuotationCount,
                rentalReportCount
            });
        }));

        res.status(200).send({
            success: true,
            companies: companiesWithCounts,
            totalCount,
            page: parseInt(page),
            limit: parseInt(limit),
            totalPages: Math.ceil(totalCount / parseInt(limit))
        });
    } catch (error) {
        console.error("Error in getting companies:", error);
        res.status(500).send({
            success: false,
            message: "Error in getting companies",
            error
        });
    }
};

// Get Single Companie
export const getCompanyById = async (req, res) => {
    try {
        const companyId = req.params.id;
        const company = await companyModel.findById(companyId);

        if (!company) {
            return res.status(404).send({
                success: false,
                message: "company not found",
                errorType: "companyNotFound"
            });
        }

        res.status(200).send({
            success: true,
            company
        });
    } catch (error) {
        console.error("Error in getting company:", error);
        res.status(500).send({
            success: false,
            message: "Error in getting company",
            error
        });
    }
};

// Update company
export const updateCompany = async (req, res) => {
    try {
        const companyId = req.params.id;
        const company = await companyModel.findById(companyId);

        if (!company) {
            return res.status(404).send({
                success: false,
                message: "company not found",
                errorType: "companyNotFound"
            });
        }

        const payload = sanitizeCompanyPayload(req.body);
        if (Array.isArray(payload.contactPersons)) {
            payload.contactPersons = payload.contactPersons.map((person) => {
                const previous = (company.contactPersons || []).find(
                    (item) =>
                        String(item.mobile || "").trim() === String(person.mobile || "").trim() ||
                        String(item.email || "").trim().toLowerCase() === String(person.email || "").trim().toLowerCase()
                );
                return {
                    ...person,
                    status: person.status || previous?.status || "Active",
                    exitedAt: person.exitedAt || previous?.exitedAt || null,
                };
            });
        }

        const updatedcompany = await companyModel.findByIdAndUpdate(
            companyId,
            payload,
            { new: true, runValidators: true }
        );

        res.status(200).send({
            success: true,
            message: "company updated successfully",
            company: updatedcompany
        });
    } catch (error) {
        console.error("Error in updating company:", error);
        res.status(500).send({
            success: false,
            message: "Error in updating company",
            error
        });
    }
};

// Delete company
export const deleteCompany = async (req, res) => {
    try {
        const companyId = req.params.id;
        const company = await companyModel.findById(companyId);

        if (!company) {
            return res.status(404).send({
                success: false,
                message: "company not found",
                errorType: "companyNotFound"
            });
        }

        await softDeleteById(companyModel, companyId, req.user?._id);

        res.status(200).send({
            success: true,
            message: TRASH_SUCCESS_MESSAGE
        });
    } catch (error) {
        console.error("Error in deleting company:", error);
        res.status(500).send({
            success: false,
            message: "Error in deleting company",
            error
        });
    }
};

// Restore company from trash
export const restoreCompany = async (req, res) => {
    try {
        const companyId = req.params.id;
        const restoredCompany = await restoreById(companyModel, companyId);

        if (!restoredCompany) {
            return res.status(404).send({
                success: false,
                message: "Company not found in trash.",
            });
        }

        res.status(200).send({
            success: true,
            message: RESTORE_SUCCESS_MESSAGE,
            company: withRecordStatus(restoredCompany),
        });
    } catch (error) {
        console.error("Error in restoring company:", error);
        res.status(500).send({
            success: false,
            message: "Error in restoring company",
            error
        });
    }
};

// Get Company by User ID
export const getCompanyByUser = async (req, res) => {
    try {
        // Assuming user ID is available in req.user._id from authentication middleware
        const userId = req.params.id;
        const companies = await companyModel.find({ "contactPersons.mobile": userId }); // Find company by user ID
        const company = (companies || []).filter((item) =>
            (item.contactPersons || []).some(
                (person) =>
                    String(person.mobile || "") === String(userId) &&
                    isActiveContactStatus(person.status)
            )
        );

        if (!company) {
            return res.status(404).send({
                success: false,
                message: "Company not found for this user",
                errorType: "companyNotFound"
            });
        }

        res.status(200).send({
            success: true,
            message: "Company fetched successfully",
            company
        });

    } catch (error) {
        console.error("Error in getting user company:", error);
        res.status(500).send({
            success: false,
            message: "Error in getting user company",
            error
        });
    }
};

// Get Company by Phone Number
export const getCompanyByPhone = async (req, res) => {
    try {
        const { phone } = req.params; // Assuming phone number is passed as a URL parameter

        if (!phone) {
            return res.status(400).send({
                success: false,
                message: "Phone number is required",
            });
        }

        const digits = String(phone).replace(/\D/g, "");
        if (digits.length < 8) {
            return res.status(400).send({
                success: false,
                message: "Enter at least 8 digits of the phone number",
            });
        }

        const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const escaped = escapeRegex(digits);
        const last8 = escapeRegex(digits.slice(-8));

        // Prefix match so 9 digits (e.g. 827056499) still finds 8270564998.
        // Keep last-8 suffix match for existing last-digit lookups.
        const company = await companyModel.find({
            $or: [
                { "contactPersons.mobile": digits },
                { "contactPersons.mobile": { $regex: `^${escaped}` } },
                { "contactPersons.mobile": { $regex: `${escaped}$` } },
                { "contactPersons.mobile": { $regex: `${last8}$` } },
            ],
        });


        if (!company) {
            return res.status(404).send({
                success: false,
                message: "Company not found with this phone number",
                errorType: "companyNotFound"
            });
        }

        res.status(200).send({
            success: true,
            message: "Company fetched successfully by phone number",
            company
        });

    } catch (error) {
        console.error("Error in getting company by phone:", error);
        res.status(500).send({
            success: false,
            message: "Error in getting company by phone",
            error
        });
    }
};