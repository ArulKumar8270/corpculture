import Credit from "../../models/creditModel.js";
import Company from "../../models/companyModel.js";
import mongoose from "mongoose";
import { softDeleteById, restoreById, getTrashListQuery, mapWithRecordStatus, TRASH_SUCCESS_MESSAGE, RESTORE_SUCCESS_MESSAGE } from "../../utils/softDelete.js";
import {
    computeCompanyCreditSummary,
    DEFAULT_CREDIT_CATEGORY,
    normalizeAllowedEmployees,
    normalizeCreditCategory,
    userCanAccessCompany,
    userCanUseCompanyCredit,
} from "../../utils/companyCreditUtil.js";

// Create Credit
export const createCredit = async (req, res) => {
    try {
        const {
            companyId,
            amount,
            description,
            creditType,
            creditCategory,
            allowedEmployees,
            unlimitedCredit,
        } = req.body;
        const createdBy = req.user._id;

        const resolvedType = creditType || 'Given';
        const isUnlimited = Boolean(unlimitedCredit) && resolvedType === 'Given';
        const resolvedAmount =
            isUnlimited && (amount === undefined || amount === null || amount === '')
                ? 0
                : amount;

        // Validate required fields
        if (!companyId || (!isUnlimited && (resolvedAmount === undefined || resolvedAmount === null || resolvedAmount === ''))) {
            return res.status(400).send({
                success: false,
                message: "Company ID and amount are required"
            });
        }

        // Validate amount
        if (isNaN(resolvedAmount) || resolvedAmount < 0) {
            return res.status(400).send({
                success: false,
                message: "Amount must be a positive number"
            });
        }

        // Check if company exists
        const company = await Company.findById(companyId);
        if (!company) {
            return res.status(404).send({
                success: false,
                message: "Company not found"
            });
        }

        const resolvedCategory = normalizeCreditCategory(creditCategory);
        const employees =
            resolvedType === 'Given'
                ? normalizeAllowedEmployees(allowedEmployees)
                : [];

        // Create credit entry
        const credit = new Credit({
            companyId,
            amount: parseFloat(resolvedAmount) || 0,
            unlimitedCredit: isUnlimited,
            description: description || '',
            creditType: resolvedType,
            creditCategory: resolvedCategory,
            allowedEmployees: employees,
            createdBy
        });

        await credit.save();

        res.status(201).send({
            success: true,
            message: "Credit added successfully",
            credit
        });
    } catch (error) {
        console.error("Error in creating credit:", error);
        res.status(500).send({
            success: false,
            message: "Error in creating credit",
            error: error.message
        });
    }
};

// Get All Credits with pagination and filters
export const getAllCredits = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            companyId,
            creditType,
            creditCategory,
            fromDate,
            toDate
        } = req.query;

        let findQuery = {};

        // Filter by companyId
        if (companyId) {
            findQuery.companyId = companyId;
        }

        // Filter by creditType
        if (creditType) {
            findQuery.creditType = creditType;
        }

        // Filter by Sales / Service / Rental
        if (creditCategory) {
            const category = normalizeCreditCategory(creditCategory);
            if (category === DEFAULT_CREDIT_CATEGORY) {
                findQuery.$or = [
                    { creditCategory: DEFAULT_CREDIT_CATEGORY },
                    { creditCategory: { $exists: false } },
                    { creditCategory: null },
                    { creditCategory: "" },
                ];
            } else {
                findQuery.creditCategory = category;
            }
        }

        // Filter by date range
        if (fromDate || toDate) {
            findQuery.createdAt = {};
            if (fromDate) {
                findQuery.createdAt.$gte = new Date(fromDate);
            }
            if (toDate) {
                const endOfDay = new Date(toDate);
                endOfDay.setHours(23, 59, 59, 999);
                findQuery.createdAt.$lte = endOfDay;
            }
        }

        // Calculate skip for pagination
        const skip = (parseInt(page) - 1) * parseInt(limit);

        const { filter, options } = getTrashListQuery(req, findQuery);

        // Get total count
        const totalCount = await Credit.countDocuments(filter).setOptions(options);

        // Fetch credits with pagination
        const credits = await Credit.find(filter)
            .setOptions(options)
            .populate('companyId', 'companyName billingAddress city state')
            .populate('createdBy', 'name email')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(parseInt(limit));

        res.status(200).send({
            success: true,
            credits: mapWithRecordStatus(credits),
            totalCount,
            page: parseInt(page),
            limit: parseInt(limit),
            totalPages: Math.ceil(totalCount / parseInt(limit))
        });
    } catch (error) {
        console.error("Error in getting credits:", error);
        res.status(500).send({
            success: false,
            message: "Error in getting credits",
            error: error.message
        });
    }
};

// Get Credit by ID
export const getCreditById = async (req, res) => {
    try {
        const credit = await Credit.findById(req.params.id)
            .populate('companyId', 'companyName billingAddress city state')
            .populate('createdBy', 'name email');

        if (!credit) {
            return res.status(404).send({
                success: false,
                message: "Credit not found"
            });
        }

        res.status(200).send({
            success: true,
            credit
        });
    } catch (error) {
        console.error("Error in getting credit:", error);
        res.status(500).send({
            success: false,
            message: "Error in getting credit",
            error: error.message
        });
    }
};

// Get Credits by Company ID
export const getCreditsByCompany = async (req, res) => {
    try {
        const { companyId } = req.params;
        const {
            page = 1,
            limit = 10
        } = req.query;

        // Calculate skip for pagination
        const skip = (parseInt(page) - 1) * parseInt(limit);

        // Get total count
        const totalCount = await Credit.countDocuments({ companyId });

        // Fetch credits for the company
        const credits = await Credit.find({ companyId })
            .populate('createdBy', 'name email')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(parseInt(limit));

        // Calculate total credit amount for the company
        const summary = await computeCompanyCreditSummary(companyId);

        res.status(200).send({
            success: true,
            credits,
            totalCount,
            page: parseInt(page),
            limit: parseInt(limit),
            totalPages: Math.ceil(totalCount / parseInt(limit)),
            summary,
        });
    } catch (error) {
        console.error("Error in getting company credits:", error);
        res.status(500).send({
            success: false,
            message: "Error in getting company credits",
            error: error.message
        });
    }
};

// Get available credit balance for logged-in user's company
export const getMyCompanyCreditBalance = async (req, res) => {
    try {
        const { companyId, category } = req.query;
        // Storefront product purchase uses Sales credit only
        const creditCategory = normalizeCreditCategory(
            category || DEFAULT_CREDIT_CATEGORY
        );

        if (!companyId || !mongoose.Types.ObjectId.isValid(companyId)) {
            return res.status(400).send({
                success: false,
                message: "Valid company ID is required",
            });
        }

        const canAccess = await userCanAccessCompany(req.user, companyId);
        if (!canAccess) {
            return res.status(403).send({
                success: false,
                message: "You do not have access to this company's credit",
            });
        }

        const canUseCredit = await userCanUseCompanyCredit(req.user, companyId, {
            category: creditCategory,
        });
        const summary = await computeCompanyCreditSummary(companyId, {
            category: creditCategory,
        });

        res.status(200).send({
            success: true,
            companyId,
            creditCategory,
            canUseCredit,
            unlimited: canUseCredit ? Boolean(summary.unlimited) : false,
            summary: canUseCredit
                ? summary
                : { ...summary, availableCredit: 0, unlimited: false },
            message: canUseCredit
                ? undefined
                : "You are not approved to use this company's credit",
        });
    } catch (error) {
        console.error("Error in getting company credit balance:", error);
        res.status(500).send({
            success: false,
            message: "Error in getting company credit balance",
            error: error.message,
        });
    }
};

// Update Credit
export const updateCredit = async (req, res) => {
    try {
        const {
            amount,
            description,
            creditType,
            creditCategory,
            allowedEmployees,
            unlimitedCredit,
        } = req.body;
        const creditId = req.params.id;

        const credit = await Credit.findById(creditId);
        if (!credit) {
            return res.status(404).send({
                success: false,
                message: "Credit not found"
            });
        }

        // Update fields
        if (amount !== undefined && amount !== null && amount !== '') {
            if (isNaN(amount) || amount < 0) {
                return res.status(400).send({
                    success: false,
                    message: "Amount must be a positive number"
                });
            }
            credit.amount = parseFloat(amount);
        }

        const nextType = creditType !== undefined ? creditType : credit.creditType;
        const nextCategory = normalizeCreditCategory(
            creditCategory !== undefined ? creditCategory : credit.creditCategory
        );

        if (unlimitedCredit !== undefined) {
            if (nextType === 'Given') {
                credit.unlimitedCredit = Boolean(unlimitedCredit);
            } else {
                credit.unlimitedCredit = false;
                if (unlimitedCredit) {
                    const existingUnlimited = await Credit.findOne({
                        companyId: credit.companyId,
                        creditType: 'Given',
                        unlimitedCredit: true,
                        isDeleted: { $ne: true },
                        ...(nextCategory === DEFAULT_CREDIT_CATEGORY
                            ? {
                                  $or: [
                                      { creditCategory: DEFAULT_CREDIT_CATEGORY },
                                      { creditCategory: { $exists: false } },
                                      { creditCategory: null },
                                      { creditCategory: '' },
                                  ],
                              }
                            : { creditCategory: nextCategory }),
                    });
                    if (!existingUnlimited) {
                        await Credit.create({
                            companyId: credit.companyId,
                            amount: 0,
                            unlimitedCredit: true,
                            creditType: 'Given',
                            creditCategory: nextCategory,
                            description: 'Unlimited credit for employee orders',
                            allowedEmployees:
                                allowedEmployees !== undefined
                                    ? normalizeAllowedEmployees(allowedEmployees)
                                    : [],
                            createdBy: req.user._id,
                        });
                    }
                } else {
                    await Credit.updateMany(
                        {
                            companyId: credit.companyId,
                            creditType: 'Given',
                            unlimitedCredit: true,
                            isDeleted: { $ne: true },
                            ...(nextCategory === DEFAULT_CREDIT_CATEGORY
                                ? {
                                      $or: [
                                          { creditCategory: DEFAULT_CREDIT_CATEGORY },
                                          { creditCategory: { $exists: false } },
                                          { creditCategory: null },
                                          { creditCategory: '' },
                                      ],
                                  }
                                : { creditCategory: nextCategory }),
                        },
                        { $set: { unlimitedCredit: false } }
                    );
                }
            }
        } else if (creditType !== undefined && creditType !== 'Given') {
            credit.unlimitedCredit = false;
        }

        if (description !== undefined) {
            credit.description = description;
        }

        if (creditType !== undefined) {
            credit.creditType = creditType;
        }

        if (creditCategory !== undefined) {
            credit.creditCategory = normalizeCreditCategory(creditCategory);
        }

        if (allowedEmployees !== undefined || creditType !== undefined) {
            const nextType = creditType !== undefined ? creditType : credit.creditType;
            credit.allowedEmployees =
                nextType === 'Given'
                    ? normalizeAllowedEmployees(
                          allowedEmployees !== undefined
                              ? allowedEmployees
                              : credit.allowedEmployees
                      )
                    : [];
        }

        await credit.save();

        res.status(200).send({
            success: true,
            message: "Credit updated successfully",
            credit
        });
    } catch (error) {
        console.error("Error in updating credit:", error);
        res.status(500).send({
            success: false,
            message: "Error in updating credit",
            error: error.message
        });
    }
};

// Delete Credit
export const deleteCredit = async (req, res) => {
    try {
        const credit = await softDeleteById(Credit, req.params.id, req.user?._id);

        if (!credit) {
            return res.status(404).send({
                success: false,
                message: "Credit not found"
            });
        }

        res.status(200).send({
            success: true,
            message: TRASH_SUCCESS_MESSAGE
        });
    } catch (error) {
        console.error("Error in deleting credit:", error);
        res.status(500).send({
            success: false,
            message: "Error in deleting credit",
            error: error.message
        });
    }
};

// Restore Credit from trash
export const restoreCredit = async (req, res) => {
    try {
        const restoredCredit = await restoreById(Credit, req.params.id);

        if (!restoredCredit) {
            return res.status(404).send({
                success: false,
                message: "Credit not found in trash."
            });
        }

        res.status(200).send({
            success: true,
            message: RESTORE_SUCCESS_MESSAGE,
            credit: mapWithRecordStatus([restoredCredit])[0],
        });
    } catch (error) {
        console.error("Error in restoring credit:", error);
        res.status(500).send({
            success: false,
            message: "Error in restoring credit",
            error: error.message
        });
    }
};
