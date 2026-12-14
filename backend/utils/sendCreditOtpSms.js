const SMS_ERROR_MESSAGES = {
    101: "Invalid SMS user",
    102: "Invalid sender ID",
    103: "Invalid contact(s)",
    104: "Invalid route",
    105: "Invalid message",
    106: "Spam blocked",
    107: "Promotional block",
    108: "Low credits in the specified route",
    109: "Promotional route works from 9am to 8:45pm only",
    110: "Invalid DLT Template ID",
};

const getSmsConfig = () => ({
    key: String(process.env.PING4SMS_API_KEY || process.env.SMS_API_KEY || "d72ca6a5fbb24fae7c9ccb5d5592af61").trim(),
    sendUrl: String(process.env.SMS_API_URL || "https://site.ping4sms.com/api/smsapi").trim(),
    creditUrl: String(process.env.SMS_CREDIT_URL || "https://site.ping4sms.com/api/creditapi").trim(),
    dlrUrl: String(process.env.SMS_DLR_URL || "https://site.ping4sms.com/api/dlrapi").trim(),
    sender: String(process.env.SMS_SENDER_ID || "PNGOTP").trim(),
    templateId: String(process.env.SMS_TEMPLATE_ID || "1507165967974501361").replace(/'/g, "").trim(),
    route: String(process.env.SMS_ROUTE || "2").trim(),
});

const normalizePhone = (value) => {
    const digits = String(value || "").replace(/\D/g, "");
    return digits.length > 10 ? digits.slice(-10) : digits;
};

const parseSmsSendResult = (raw) => {
    const text = String(raw || "").trim();
    const code = Number(text);
    if (SMS_ERROR_MESSAGES[code]) {
        return { ok: false, code, message: SMS_ERROR_MESSAGES[code] };
    }
    if (!text) {
        return { ok: false, message: "Empty SMS API response" };
    }
    return { ok: true, messageId: text };
};

export const isSmsConfigured = () => Boolean(getSmsConfig().key);

/**
 * Send credit checkout OTP through Ping4SMS.
 * Route 2 is Transactional (this account has credits there).
 */
export const sendCreditOtpSms = async (phone, otp) => {
    const cfg = getSmsConfig();
    if (!cfg.key) {
        console.log(`[credit-otp] SMS API not configured yet. OTP for ${phone}: ${otp}`);
        return {
            sent: false,
            configured: false,
            message: "SMS API is not configured yet",
        };
    }

    const number = normalizePhone(phone);
    // Must match the approved DLT template exactly, including the PNGOTP suffix.
    const message = `Dear Customer,${otp} is your verification code - PNGOTP`;
    const params = new URLSearchParams({
        key: cfg.key,
        route: cfg.route || "2",
        sender: cfg.sender || "PNGOTP",
        number,
        sms: message,
        templateid: cfg.templateId || "1507165967974501361",
    });

    try {
        const response = await fetch(`${cfg.sendUrl}?${params.toString()}`, {
            method: "GET",
        });
        const text = await response.text();
        console.log("[credit-otp] SMS API response:", text, "to", number);
        const parsed = parseSmsSendResult(text);
        if (!response.ok || !parsed.ok) {
            console.error("[credit-otp] SMS API error:", text);
            return {
                sent: false,
                configured: true,
                message: parsed.message || "Failed to send OTP SMS",
            };
        }

        let delivery = null;
        try {
            await new Promise((resolve) => setTimeout(resolve, 1500));
            delivery = await getSmsDeliveryReport(parsed.messageId);
            console.log("[credit-otp] SMS delivery report:", delivery);
        } catch (dlrError) {
            console.error("[credit-otp] SMS delivery report failed:", dlrError);
        }

        return {
            sent: true,
            configured: true,
            messageId: parsed.messageId,
            delivery,
        };
    } catch (error) {
        console.error("[credit-otp] SMS send failed:", error);
        return { sent: false, configured: true, message: "Failed to send OTP SMS" };
    }
};

export const getSmsDeliveryReport = async (messageId) => {
    const cfg = getSmsConfig();
    if (!cfg.key || !messageId) return null;
    const params = new URLSearchParams({
        key: cfg.key,
        messageid: String(messageId),
    });
    const response = await fetch(`${cfg.dlrUrl}?${params.toString()}`);
    const text = await response.text();
    try {
        return JSON.parse(text);
    } catch {
        return { raw: text };
    }
};

export const getSmsRemainingCredits = async () => {
    const cfg = getSmsConfig();
    if (!cfg.key) {
        return {
            configured: false,
            route: cfg.route,
            routeName: "",
            credits: 0,
        };
    }

    const routesToCheck = [...new Set([cfg.route, "2", "4"])];
    const results = [];

    for (const route of routesToCheck) {
        const params = new URLSearchParams({ key: cfg.key, route });
        const response = await fetch(`${cfg.creditUrl}?${params.toString()}`);
        const text = await response.text();
        let data = null;
        try {
            data = JSON.parse(text);
        } catch {
            data = { raw: text };
        }
        const credits = data?.Credits != null && data.Credits !== "" ? Number(data.Credits) : null;
        results.push({
            route,
            routeName: data?.Route || "",
            credits: Number.isFinite(credits) ? credits : null,
            raw: data,
        });
    }

    const preferred =
        results.find((row) => row.route === cfg.route && row.credits != null) ||
        results.find((row) => row.credits != null) ||
        results[0];

    return {
        configured: true,
        route: preferred?.route || cfg.route,
        routeName: preferred?.routeName || "",
        credits: preferred?.credits ?? 0,
        routes: results,
    };
};
