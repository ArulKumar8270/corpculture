export const normalizePhoneDigits = (value) => {
    const digits = String(value || "").replace(/\D/g, "");
    if (digits.length >= 10) return digits.slice(-10);
    return digits;
};
