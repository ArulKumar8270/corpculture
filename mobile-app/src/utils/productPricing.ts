export const DEFAULT_PRICE_COMPANY_ID = 'default';

const asNumber = (value: unknown, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const isDefaultCompanyId = (companyId?: string | null) => {
  const id = String(companyId || '').trim();
  return !id || id === DEFAULT_PRICE_COMPANY_ID || id === 'null' || id === 'undefined';
};

const rangeCompanyId = (range: any) => {
  if (!range || typeof range !== 'object') return DEFAULT_PRICE_COMPANY_ID;
  if (range.isDefault === true) return DEFAULT_PRICE_COMPANY_ID;
  const raw = range.companyId;
  if (raw == null || raw === '') return DEFAULT_PRICE_COMPANY_ID;
  if (typeof raw === 'object') {
    return String(raw._id || raw.id || DEFAULT_PRICE_COMPANY_ID);
  }
  return String(raw);
};

/** Prefer company-specific ranges; otherwise use default / legacy ranges. */
export const getPriceRangesForCompany = (priceRange: any, companyId?: string | null) => {
  const ranges = Array.isArray(priceRange) ? priceRange : [];
  if (!ranges.length) return [];

  if (!isDefaultCompanyId(companyId)) {
    const companyRanges = ranges.filter(
      (range) => rangeCompanyId(range) === String(companyId)
    );
    if (companyRanges.length) return companyRanges;
  }

  const defaultRanges = ranges.filter((range) =>
    isDefaultCompanyId(rangeCompanyId(range))
  );
  return defaultRanges.length ? defaultRanges : ranges.filter((range) => !range.companyId);
};

export const matchQuantityRange = (ranges: any[], quantity: number) => {
  const qty = asNumber(quantity, 0);
  return (Array.isArray(ranges) ? ranges : []).find((range) => {
    const from = asNumber(range?.from, Number.NEGATIVE_INFINITY);
    const to = asNumber(range?.to, Number.POSITIVE_INFINITY);
    return qty >= from && qty <= to;
  });
};

/** Unit price for a product/cart line using company ranges when available. */
export const getProductUnitPrice = (
  item: any,
  quantity?: number,
  companyId?: string | null
) => {
  const qty = asNumber(quantity ?? item?.quantity, 0);
  const ranges = getPriceRangesForCompany(item?.priceRange, companyId);
  const matched = matchQuantityRange(ranges, qty);
  if (matched) return asNumber(matched.price, 0);
  return asNumber(item?.discountPrice, asNumber(item?.price, 0));
};

export const getMatchedPriceRange = (
  item: any,
  quantity?: number,
  companyId?: string | null
) => {
  const qty = asNumber(quantity ?? item?.quantity, 0);
  const ranges = getPriceRangesForCompany(item?.priceRange, companyId);
  return matchQuantityRange(ranges, qty) || null;
};

/** Sum GST % from populated gstType docs or raw percentage fields. */
export const getProductGstPercent = (gstType: any) => {
  if (!Array.isArray(gstType) || !gstType.length) {
    return asNumber(gstType?.gstPercentage, 0);
  }
  return gstType.reduce((sum: number, entry: any) => {
    if (entry == null) return sum;
    if (typeof entry === 'object') {
      return sum + asNumber(entry.gstPercentage, 0);
    }
    return sum;
  }, 0);
};

export const getProductGstAmount = (taxableAmount: number, gstPercent: number) => {
  const taxable = asNumber(taxableAmount, 0);
  const percent = asNumber(gstPercent, 0);
  return Number(((taxable * percent) / 100).toFixed(2));
};
