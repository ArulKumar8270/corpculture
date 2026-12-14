import mongoose from "mongoose";
import Credit from "../models/creditModel.js";
import Company from "../models/companyModel.js";

export const CREDIT_CATEGORIES = ["Sales", "Service", "Rental"];
export const DEFAULT_CREDIT_CATEGORY = "Sales";

export const normalizeCreditCategory = (value) => {
    const category = String(value || "").trim();
    return CREDIT_CATEGORIES.includes(category) ? category : DEFAULT_CREDIT_CATEGORY;
};

/**
 * Credit summary for a company, optionally scoped to Sales / Service / Rental.
 * Product purchase must use category "Sales".
 * Legacy rows without creditCategory count as Sales.
 */
export const computeCompanyCreditSummary = async (companyId, options = {}) => {
    const empty = {
        totalGiven: 0,
        totalUsed: 0,
        totalAdjusted: 0,
        availableCredit: 0,
        unlimited: false,
    };
    if (!companyId || !mongoose.Types.ObjectId.isValid(companyId)) {
        return empty;
    }

    const category = options.category
        ? normalizeCreditCategory(options.category)
        : null;

    const match = {
        companyId: new mongoose.Types.ObjectId(companyId),
        isDeleted: { $ne: true },
    };

    if (category) {
        if (category === DEFAULT_CREDIT_CATEGORY) {
            match.$or = [
                { creditCategory: DEFAULT_CREDIT_CATEGORY },
                { creditCategory: { $exists: false } },
                { creditCategory: null },
                { creditCategory: "" },
            ];
        } else {
            match.creditCategory = category;
        }
    }

    const totalCreditResult = await Credit.aggregate([
        { $match: match },
        {
            $group: {
                _id: "$creditType",
                total: { $sum: "$amount" },
            },
        },
    ]);

    let totalGiven = 0;
    let totalUsed = 0;
    let totalAdjusted = 0;

    totalCreditResult.forEach((item) => {
        if (item._id === "Given") totalGiven = item.total;
        else if (item._id === "Used") totalUsed = item.total;
        else if (item._id === "Adjusted") totalAdjusted = item.total;
    });

    const availableCredit = Math.max(0, totalGiven - totalUsed + totalAdjusted);

    const unlimitedMatch = {
        ...match,
        creditType: "Given",
        unlimitedCredit: true,
    };
    const unlimited = Boolean(await Credit.exists(unlimitedMatch));

    return {
        totalGiven,
        totalUsed,
        totalAdjusted,
        availableCredit,
        unlimited,
        creditCategory: category || "All",
    };
};

const normalizePhone = (value) => String(value || "").replace(/\D/g, "");

const phonesMatch = (a, b) => {
    const left = normalizePhone(a);
    const right = normalizePhone(b);
    if (!left || !right) return false;
    if (left === right) return true;
    const minLen = Math.min(left.length, right.length, 8);
    if (minLen < 8) return false;
    return left.slice(-8) === right.slice(-8);
};

const emailsMatch = (a, b) => {
    const left = String(a || "").trim().toLowerCase();
    const right = String(b || "").trim().toLowerCase();
    return !!left && !!right && left === right;
};

export const employeeMatchesUser = (employee, user) => {
    if (!employee || !user) return false;
    if (phonesMatch(employee.mobile, user.phone)) return true;
    if (emailsMatch(employee.email, user.email)) return true;
    return false;
};

export const normalizeAllowedEmployees = (employees = []) => {
    if (!Array.isArray(employees)) return [];
    return employees
        .map((emp) => {
            const status = ["Pending", "Approved", "Rejected"].includes(emp?.status)
                ? emp.status
                : "Pending";
            return {
                name: String(emp?.name || "").trim(),
                mobile: String(emp?.mobile || "").trim(),
                email: String(emp?.email || "").trim(),
                designation: String(emp?.designation || "").trim(),
                status,
            };
        })
        .filter((emp) => emp.name || emp.mobile || emp.email);
};

export const userCanAccessCompany = async (user, companyId) => {
    if (!user || !companyId || !mongoose.Types.ObjectId.isValid(companyId)) {
        return false;
    }

    const company = await Company.findById(companyId).lean();
    if (!company) return false;

    const userId = String(user._id || "");
    if (company.userId && String(company.userId) === userId) {
        return true;
    }

    const phone = String(user.phone || "").trim();
    const email = String(user.email || "").trim();
    if (!phone && !email) return false;

    return (company.contactPersons || []).some((cp) => employeeMatchesUser(cp, user));
};

/**
 * Company member may use credit when:
 * - no Given credits (for category) restrict employees, OR
 * - user is Approved on at least one Given credit's allowedEmployees list
 */
export const userCanUseCompanyCredit = async (
    user,
    companyId,
    options = {}
) => {
    const canAccess = await userCanAccessCompany(user, companyId);
    if (!canAccess) return false;

    const category = normalizeCreditCategory(
        options.category || DEFAULT_CREDIT_CATEGORY
    );

    const categoryFilter =
        category === DEFAULT_CREDIT_CATEGORY
            ? {
                  $or: [
                      { creditCategory: DEFAULT_CREDIT_CATEGORY },
                      { creditCategory: { $exists: false } },
                      { creditCategory: null },
                      { creditCategory: "" },
                  ],
              }
            : { creditCategory: category };

    const givenCredits = await Credit.find({
        companyId,
        creditType: "Given",
        isDeleted: { $ne: true },
        ...categoryFilter,
    })
        .select("allowedEmployees")
        .lean();

    const restricted = givenCredits.filter(
        (credit) =>
            Array.isArray(credit.allowedEmployees) &&
            credit.allowedEmployees.length > 0
    );

    if (!restricted.length) return true;

    return restricted.some((credit) =>
        (credit.allowedEmployees || []).some(
            (emp) =>
                emp?.status === "Approved" && employeeMatchesUser(emp, user)
        )
    );
};

export const recordCreditUsed = async ({
    companyId,
    amount,
    createdBy,
    description,
    creditCategory = DEFAULT_CREDIT_CATEGORY,
}) => {
    const credit = new Credit({
        companyId,
        amount: parseFloat(amount),
        creditType: "Used",
        creditCategory: normalizeCreditCategory(creditCategory),
        description: description || "",
        createdBy,
    });
    await credit.save();
    return credit;
};
