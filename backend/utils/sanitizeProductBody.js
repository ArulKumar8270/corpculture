const isBlank = (value) =>
    value === undefined ||
    value === null ||
    String(value).trim() === "" ||
    String(value) === "undefined" ||
    String(value) === "null";

const toOptionalNumber = (value) => {
    if (isBlank(value)) return undefined;
    const n = Number(value);
    return Number.isFinite(n) ? n : undefined;
};

const parseJsonList = (value) => {
    if (isBlank(value)) return [];
    const list = Array.isArray(value) ? value : [value];
    return list
        .map((item) => {
            if (item == null) return null;
            if (typeof item === "object") return item;
            try {
                return JSON.parse(item);
            } catch {
                return null;
            }
        })
        .filter(Boolean);
};

const parseIdList = (value) => {
    if (isBlank(value)) return [];
    if (typeof value === "string") {
        const trimmed = value.trim();
        if (trimmed.startsWith("[")) {
            try {
                const parsed = JSON.parse(trimmed);
                return parseIdList(parsed);
            } catch {
                return trimmed ? [trimmed] : [];
            }
        }
        return trimmed ? [trimmed] : [];
    }
    const list = Array.isArray(value) ? value : [value];
    return list
        .map((item) => {
            if (item == null) return "";
            if (typeof item === "object") return String(item._id || item.id || "").trim();
            return String(item).trim();
        })
        .filter(Boolean);
};

const OPTIONAL_NUMBERS = [
    "installationCost",
    "deliveryCharge",
    "weight",
    "length",
    "width",
    "height",
    "discountPrice",
    "warranty",
];

export const sanitizeProductBody = (body = {}) => {
    const next = { ...body };
    for (const key of OPTIONAL_NUMBERS) {
        const n = toOptionalNumber(next[key]);
        if (n === undefined) delete next[key];
        else next[key] = n;
    }
    if (next.hsn !== undefined) {
        next.hsn = isBlank(next.hsn) ? "" : String(next.hsn).trim();
    }
    if (next.gstType !== undefined) {
        next.gstType = parseIdList(next.gstType);
    }
    if (next.specifications !== undefined) {
        next.specifications = parseJsonList(next.specifications);
    }
    next.priceRange = parseJsonList(next.priceRange).map((range) => {
        const companyId =
            range?.companyId == null || String(range.companyId).trim() === ""
                ? "default"
                : String(range.companyId).trim();
        const isDefault = companyId === "default" || range?.isDefault === true;
        return {
            ...range,
            companyId: isDefault ? "default" : companyId,
            companyName: String(range?.companyName || (isDefault ? "Default" : "")).trim() ||
                (isDefault ? "Default" : ""),
            isDefault,
        };
    });
    return next;
};
