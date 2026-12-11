import {
    getProductGstAmount,
    getProductGstPercent,
    getProductUnitPrice,
} from "./productPricing.js";

/** Unit product price from cart/catalog item (company price range or discount). */
export const getCartItemBaseUnit = (item, companyId) =>
    getProductUnitPrice(item, item?.quantity, companyId ?? item?.pricingCompanyId);

/** Line total for a cart item: (base × qty) + GST + delivery + installation. */
export const getCartItemLineTotal = (item, companyId) => {
    const qty = Number(item?.quantity) || 0;
    const base = getCartItemBaseUnit(item, companyId);
    const taxable = base * qty;
    const gstPercent =
        item?.gstPercentage != null
            ? Number(item.gstPercentage) || 0
            : getProductGstPercent(item?.gstType);
    const gstAmount =
        item?.gstAmount != null
            ? Number(item.gstAmount) || 0
            : getProductGstAmount(taxable, gstPercent);
    const delivery = Number(item?.deliveryCharge) || 0;
    const install = item?.isInstalation ? Number(item?.installationCost) || 0 : 0;
    return taxable + gstAmount + delivery + install;
};

/** Order total from cart items. */
export const computeOrderAmountFromItems = (orderItems, companyId) => {
    if (!Array.isArray(orderItems)) return 0;
    return Number(
        orderItems.reduce(
            (sum, item) => sum + getCartItemLineTotal(item, companyId),
            0
        )
    );
};

/**
 * Base unit stored on order line items (excludes flat delivery/installation).
 * Legacy orders stored price as base + delivery + installation.
 */
export const getStoredOrderProductBaseUnit = (product) => {
    const price = Number(product?.price) || 0;
    const discount = Number(product?.discountPrice) || 0;
    const delivery = Number(product?.deliveryCharge) || 0;
    const install = product?.isInstalation ? Number(product?.installationCost) || 0 : 0;
    const flatFees = delivery + install;

    if (flatFees <= 0) {
        return price || discount;
    }

    if (discount > 0 && Math.abs(price - discount - flatFees) < 0.01) {
        return discount;
    }

    return price || discount;
};

/** Line total from a persisted order product line. */
export const getStoredOrderProductLineTotal = (product) => {
    const qty = Number(product?.quantity) || 1;
    const base = getStoredOrderProductBaseUnit(product);
    const taxable = base * qty;
    const gstAmount =
        product?.gstAmount != null
            ? Number(product.gstAmount) || 0
            : getProductGstAmount(taxable, Number(product?.gstPercentage) || 0);
    const delivery = Number(product?.deliveryCharge) || 0;
    const install = product?.isInstalation ? Number(product?.installationCost) || 0 : 0;
    return taxable + gstAmount + delivery + install;
};

/** Sum of line totals for persisted order products. */
export const computeOrderAmountFromStoredProducts = (products) => {
    if (!Array.isArray(products)) return 0;
    return Number(
        products.reduce((sum, p) => sum + getStoredOrderProductLineTotal(p), 0)
    );
};
