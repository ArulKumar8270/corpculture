import companyModel from "../models/companyModel.js";

const normalizePhone = (value) => String(value || "").replace(/\D/g, "");

const escapeRegex = (value) => String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const phonesMatch = (a, b) => {
    const left = normalizePhone(a);
    const right = normalizePhone(b);
    if (!left || !right) return false;
    if (left === right) return true;
    const minLen = Math.min(left.length, right.length, 8);
    if (minLen < 8) return false;
    return left.slice(-8) === right.slice(-8);
};

export const emailsMatch = (a, b) => {
    const left = String(a || "").trim().toLowerCase();
    const right = String(b || "").trim().toLowerCase();
    return !!left && !!right && left === right;
};

export const isActiveContactStatus = (status) => {
    const value = String(status || "Active").trim();
    return !value || value === "Active";
};

export const contactMatchesUser = (contact, user) => {
    if (!contact || !user) return false;
    if (phonesMatch(contact.mobile, user.phone)) return true;
    if (emailsMatch(contact.email, user.email)) return true;
    return false;
};

export const findUserContactIndex = (contactPersons = [], user) => {
    if (!Array.isArray(contactPersons) || !user) return -1;
    return contactPersons.findIndex((contact) => contactMatchesUser(contact, user));
};

export const getUserActiveContact = (company, user) => {
    const contacts = Array.isArray(company?.contactPersons) ? company.contactPersons : [];
    return contacts.find(
        (contact) => contactMatchesUser(contact, user) && isActiveContactStatus(contact.status)
    ) || null;
};

export const companyHasActiveUser = (company, user) => Boolean(getUserActiveContact(company, user));

export const buildUserCompanyMatchQuery = (user) => {
    const phone = String(user?.phone || "").replace(/\D/g, "");
    const email = String(user?.email || "").trim();
    const query = { $or: [] };

    if (phone) {
        const escaped = escapeRegex(phone);
        const last8 = phone.slice(-8);
        query.$or.push(
            { "contactPersons.mobile": phone },
            { "contactPersons.mobile": { $regex: `${escaped}$` } }
        );
        if (last8.length === 8) {
            query.$or.push({ "contactPersons.mobile": { $regex: `${escapeRegex(last8)}$` } });
        }
    }
    if (email) {
        query.$or.push({
            "contactPersons.email": new RegExp(`^${escapeRegex(email)}$`, "i"),
        });
    }
    return query.$or.length ? query : null;
};

export const findUserInvolvedCompanies = async (user, { search = "", select = "companyName city contactPersons", limit = 200 } = {}) => {
    const matchQuery = buildUserCompanyMatchQuery(user);
    if (!matchQuery) return [];
    const findQuery = { ...matchQuery };
    const trimmedSearch = String(search || "").trim();
    if (trimmedSearch) {
        findQuery.companyName = { $regex: escapeRegex(trimmedSearch), $options: "i" };
    }
    const companies = await companyModel
        .find(findQuery)
        .select(select)
        .sort({ companyName: 1 })
        .limit(limit)
        .lean();
    return companies.filter((company) => companyHasActiveUser(company, user));
};

export const findUserInvolvedCompanyIds = async (user) => {
    const companies = await findUserInvolvedCompanies(user, { select: "_id contactPersons", limit: 500 });
    return companies.map((company) => company._id);
};

export const userIsInvolvedWithCompany = async (user, companyId) => {
    if (!user || !companyId) return false;
    const company = await companyModel.findById(companyId).select("contactPersons").lean();
    return companyHasActiveUser(company, user);
};

export const snapshotCompanyDetails = (company = {}) => ({
    companyName: company.companyName || "",
    billingAddress: company.billingAddress || "",
    city: company.city || "",
    state: company.state || "",
    pincode: company.pincode || "",
    gstNo: company.gstNo || "",
    invoiceType: company.invoiceType || "",
    customerType: company.customerType || "",
    customerComplaint: company.customerComplaint || "",
    serviceDeliveryAddresses: Array.isArray(company.serviceDeliveryAddresses)
        ? company.serviceDeliveryAddresses.map((addr) => ({
            address: addr?.address || "",
            pincode: addr?.pincode || "",
        }))
        : [],
    contactPersons: Array.isArray(company.contactPersons)
        ? company.contactPersons.map((person) => ({
            name: person?.name || "",
            mobile: person?.mobile || "",
            email: person?.email || "",
            designation: person?.designation || "",
            dob: person?.dob || "",
            canReceiveCreditOtp: Boolean(person?.canReceiveCreditOtp),
            status: person?.status || "Active",
        }))
        : [],
});

export const snapshotUserDetails = (user = {}) => ({
    _id: user._id,
    name: user.name || "",
    email: user.email || "",
    phone: user.phone || "",
    role: user.role,
});
