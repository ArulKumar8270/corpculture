/* eslint-disable react/prop-types */
import VerifiedUserIcon from "@mui/icons-material/VerifiedUser";
import { useFrontHomeSettings } from "../../../context/frontHomeSettings";
import { useAuth } from "../../../context/auth";
import {
    getProductGstAmount,
    getProductGstPercent,
    getProductUnitPrice,
} from "../../../utils/productPricing";

const PriceCard = ({ cartItems }) => {
    const { sales } = useFrontHomeSettings();
    const { selectedCompany } = useAuth();
    const companyId =
        selectedCompany && selectedCompany !== "new" ? selectedCompany : null;

    const getPrice = (item) =>
        getProductUnitPrice(item, item.quantity || 0, companyId);

    const subtotal = cartItems.reduce((sum, item) => {
        const itemPrice = getPrice(item);
        return sum + itemPrice * (item.quantity || 0);
    }, 0);

    const totalGst = cartItems.reduce((sum, item) => {
        const taxable = getPrice(item) * (item.quantity || 0);
        const gstPercent = getProductGstPercent(item?.gstType);
        return sum + getProductGstAmount(taxable, gstPercent);
    }, 0);

    const totalDiscount = cartItems.reduce((sum, item) => {
        const regularPrice = item.price * (item.quantity || 0);
        const actualPrice = getPrice(item) * (item.quantity || 0);
        return sum + (regularPrice - actualPrice);
    }, 0);

    const totalDeliveryCharges = cartItems.reduce((sum, item) => {
        return sum + (item.deliveryCharge || 0);
    }, 0);

    const totalInstallationCharges = cartItems.reduce((sum, item) => {
        return sum + (item.isInstalation ? item.installationCost || 0 : 0);
    }, 0);

    const totalAmount =
        subtotal + totalGst + totalDeliveryCharges + totalInstallationCharges;

    return (
        <div className="flex sticky top-16 sm:h-screen flex-col sm:w-4/12 sm:px-1">
            <div className="flex flex-col bg-white rounded-2xl shadow-lg">
                <h1 className="px-8 py-5 border-b font-bold text-gray-800 text-xl rounded-t-2xl bg-gradient-to-r from-[#019ee3] to-[#afcb09] text-white">
                    PRICE DETAILS
                </h1>

                <div className="flex flex-col gap-4 p-8 pb-5">
                    <p className="flex justify-between text-base">
                        Price ({cartItems?.length} item)
                        <span className="font-semibold text-gray-800">
                            ₹{subtotal.toLocaleString()}
                        </span>
                    </p>
                    <p className="flex justify-between text-base">
                        GST
                        <span className="font-semibold text-gray-800">
                            ₹{totalGst.toLocaleString()}
                        </span>
                    </p>
                    <p className="flex justify-between text-base">
                        Discount
                        <span className="text-primaryGreen font-semibold">
                            - ₹{totalDiscount.toLocaleString()}
                        </span>
                    </p>
                    <p className="flex justify-between text-base">
                        Delivery/Freight Charges
                        <span className="text-primaryGreen font-semibold">
                            ₹{totalDeliveryCharges.toLocaleString()}
                        </span>
                    </p>
                    <p className="flex justify-between text-base">
                        Instalation Charges
                        <span className="text-primaryGreen font-semibold">
                            ₹{totalInstallationCharges.toLocaleString()}
                        </span>
                    </p>
                    <div className="border border-dashed"></div>
                    <p className="flex justify-between text-lg font-bold text-gray-900">
                        Total Amount
                        <span>₹{totalAmount.toLocaleString()}</span>
                    </p>
                    <div className="border border-dashed"></div>
                    <p className="font-bold text-primaryGreen text-base bg-[#f7fafd] rounded-lg px-3 py-2">
                        You will save ₹{totalDiscount.toLocaleString()} on this order
                    </p>
                </div>
            </div>
            <div className="flex gap-3 items-center my-4 p-3 bg-white rounded-xl shadow">
                <VerifiedUserIcon className="text-[#019ee3]" sx={{ fontSize: 28 }} />
                <p className="text-gray-600 w-full text-[15px] font-semibold">
                    {sales?.showAssuredBadge
                        ? `${sales?.assuredBadgeLabel || "Corpculture Assured"} — Safe payments, easy returns, authentic products.`
                        : "Safe and Secure Payments. Easy returns. 100% Authentic products."}
                </p>
            </div>
        </div>
    );
};

export default PriceCard;
