import AsyncStorage from '@react-native-async-storage/async-storage';

const STATE_OPTIONS = [
  { code: 'AN', name: 'Andaman and Nicobar Islands' },
  { code: 'AP', name: 'Andhra Pradesh' },
  { code: 'AR', name: 'Arunachal Pradesh' },
  { code: 'AS', name: 'Assam' },
  { code: 'BR', name: 'Bihar' },
  { code: 'CG', name: 'Chandigarh' },
  { code: 'CH', name: 'Chhattisgarh' },
  { code: 'DH', name: 'Dadra and Nagar Haveli' },
  { code: 'DD', name: 'Daman and Diu' },
  { code: 'DL', name: 'Delhi' },
  { code: 'GA', name: 'Goa' },
  { code: 'GJ', name: 'Gujarat' },
  { code: 'HR', name: 'Haryana' },
  { code: 'HP', name: 'Himachal Pradesh' },
  { code: 'JK', name: 'Jammu and Kashmir' },
  { code: 'JH', name: 'Jharkhand' },
  { code: 'KA', name: 'Karnataka' },
  { code: 'KL', name: 'Kerala' },
  { code: 'LD', name: 'Lakshadweep' },
  { code: 'MP', name: 'Madhya Pradesh' },
  { code: 'MH', name: 'Maharashtra' },
  { code: 'MN', name: 'Manipur' },
  { code: 'ML', name: 'Meghalaya' },
  { code: 'MZ', name: 'Mizoram' },
  { code: 'NL', name: 'Nagaland' },
  { code: 'OR', name: 'Odisha' },
  { code: 'PY', name: 'Puducherry' },
  { code: 'PB', name: 'Punjab' },
  { code: 'RJ', name: 'Rajasthan' },
  { code: 'SK', name: 'Sikkim' },
  { code: 'TN', name: 'Tamil Nadu' },
  { code: 'TS', name: 'Telangana' },
  { code: 'TR', name: 'Tripura' },
  { code: 'UP', name: 'Uttar Pradesh' },
  { code: 'UK', name: 'Uttarakhand' },
  { code: 'WB', name: 'West Bengal' },
];

const resolveStateCode = (stateValue: unknown) => {
  if (!stateValue) return '';
  const trimmed = String(stateValue).trim();
  if (!trimmed) return '';
  if (trimmed.length <= 3) {
    const byCode = STATE_OPTIONS.find(
      (s) => s.code.toLowerCase() === trimmed.toLowerCase()
    );
    return byCode?.code || trimmed;
  }
  const byName = STATE_OPTIONS.find(
    (s) => s.name.toLowerCase() === trimmed.toLowerCase()
  );
  return byName?.code || trimmed;
};

const last10Digits = (value: unknown) => {
  const digits = String(value || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
};

/** Mobile number of the logged-in employee, not the company's first contact. */
export const getLoggedInEmployeePhone = (company: any, user: any = '') => {
  const userPhone = typeof user === 'object' && user ? user.phone : user;
  const userEmail = typeof user === 'object' && user ? user.email : '';
  const fromProfile = last10Digits(userPhone);
  if (fromProfile) return fromProfile;

  const contacts = Array.isArray(company?.contactPersons) ? company.contactPersons : [];
  const email = String(userEmail || '').trim().toLowerCase();
  const match = email
    ? contacts.find((person: any) => String(person?.email || '').trim().toLowerCase() === email)
    : null;
  return last10Digits(match?.mobile);
};

export const getCompanyShippingDefaults = (company: any, user: any = '') => {
  if (!company) return null;

  const deliveries = Array.isArray(company.serviceDeliveryAddresses)
    ? company.serviceDeliveryAddresses
    : [];
  const primaryDelivery = deliveries.find((addr: any) => addr?.address?.trim());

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

export const storeCompanyShippingInfo = async (company: any, user: any = '') => {
  const defaults = getCompanyShippingDefaults(company, user);
  if (!defaults?.address) return false;
  await AsyncStorage.setItem('shippingInfo', JSON.stringify(defaults));
  return true;
};
