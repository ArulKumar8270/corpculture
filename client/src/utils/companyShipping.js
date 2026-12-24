import states from './states';

const resolveStateCode = (stateValue) => {
    if (!stateValue) return '';
    const trimmed = String(stateValue).trim();
    if (!trimmed) return '';
    if (trimmed.length <= 3) {
        const byCode = states.find(
            (s) => s.code.toLowerCase() === trimmed.toLowerCase()
        );
        return byCode?.code || trimmed;
    }
    const byName = states.find(
        (s) => s.name.toLowerCase() === trimmed.toLowerCase()
    );
    return byName?.code || trimmed;
};

const last10Digits = (value) => {
    const digits = String(value || '').replace(/\D/g, '');
    return digits.length >= 10 ? digits.slice(-10) : digits;
};

/** Mobile number of the logged-in employee, not the company's first contact. */
export const getLoggedInEmployeePhone = (company, user) => {
    const userPhone = typeof user === 'object' && user ? user.phone : user;
    const userEmail = typeof user === 'object' && user ? user.email : '';
    const fromProfile = last10Digits(userPhone);
    if (fromProfile) return fromProfile;

    const contacts = Array.isArray(company?.contactPersons) ? company.contactPersons : [];
    const email = String(userEmail || '').trim().toLowerCase();
    const match = email
        ? contacts.find((person) => String(person?.email || '').trim().toLowerCase() === email)
        : null;
    return last10Digits(match?.mobile);
};

export const getCompanyShippingDefaults = (company, user = '') => {
    if (!company) return null;

    const deliveries = Array.isArray(company.serviceDeliveryAddresses)
        ? company.serviceDeliveryAddresses
        : [];
    const primaryDelivery = deliveries.find((addr) => addr?.address?.trim());

    const address =
        primaryDelivery?.address?.trim() ||
        company.billingAddress?.trim() ||
        '';
    const pincode =
        primaryDelivery?.pincode?.trim() ||
        company.pincode?.trim() ||
        '';

    return {
        address,
        city: company.city?.trim() || '',
        state: resolveStateCode(company.state),
        pincode,
        phoneNo: getLoggedInEmployeePhone(company, user),
        landmark: '',
        country: 'IN',
    };
};

/** Invoice-style label: "address - pincode" */
export const formatServiceDeliveryAddress = (addr) => {
    if (!addr) return '';
    if (typeof addr === 'string') return addr.trim();
    const address = String(addr.address || '').trim();
    const pincode = String(addr.pincode || '').trim();
    if (address && pincode) return `${address} - ${pincode}`;
    return address || pincode;
};

export const listServiceDeliveryAddresses = (company) => {
    const deliveries = Array.isArray(company?.serviceDeliveryAddresses)
        ? company.serviceDeliveryAddresses
        : [];
    return deliveries.map(formatServiceDeliveryAddress).filter(Boolean);
};

export const getCompanyBillingOption = (company) => {
    if (!company) return null;
    const address = String(company.billingAddress || '').trim();
    if (!address) return null;
    return {
        type: 'billing',
        address,
        city: String(company.city || '').trim(),
        state: resolveStateCode(company.state),
        pincode: String(company.pincode || '').trim(),
        label: [address, company.city, company.state, company.pincode].filter(Boolean).join(', '),
    };
};

export const getCompanyDeliveryOptions = (company) => {
    const deliveries = Array.isArray(company?.serviceDeliveryAddresses)
        ? company.serviceDeliveryAddresses
        : [];
    return deliveries
        .map((addr, index) => {
            const address = String(addr?.address || '').trim();
            const pincode = String(addr?.pincode || '').trim();
            if (!address) return null;
            return {
                type: 'delivery',
                index,
                address,
                pincode,
                city: String(company.city || '').trim(),
                state: resolveStateCode(company.state),
                label: formatServiceDeliveryAddress(addr),
            };
        })
        .filter(Boolean);
};

export const storeCompanyShippingInfo = (company, user = '') => {
    const defaults = getCompanyShippingDefaults(company, user);
    if (!defaults?.address) return false;
    localStorage.setItem('shippingInfo', JSON.stringify({ ...defaults, source: 'company' }));
    return true;
};
