import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import Select from "@mui/material/Select";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import { useState, useEffect, useRef } from "react";
import states from "../../../utils/states";
import { toast } from "react-toastify";
import { useCart } from "../../../context/cart";
import { useAuth } from "../../../context/auth";
import { useFrontHomeSettings } from "../../../context/frontHomeSettings";
import { getCompanyShippingDefaults, getLoggedInEmployeePhone } from "../../../utils/companyShipping";
import { computeOrderAmountFromItems } from "../../../utils/functions";
import axios from "axios";

import SeoData from "../../../SEO/SeoData";
import PriceCard from "./PriceCard";
import { useNavigate } from "react-router-dom";

const Shipping = () => {
    const parseShippingInfo = () => {
        try {
            const info = localStorage.getItem("shippingInfo");
            return info ? JSON.parse(info) : null;
        } catch {
            return null;
        }
    };
    const shippingInfo = parseShippingInfo();
    const storedOrderRef = localStorage.getItem("orderReferenceNo") || "";

    const [cartItems] = useCart();
    const { auth, selectedCompany, companyDetails } = useAuth();
    const { sales } = useFrontHomeSettings();
    const navigate = useNavigate();
    const [payOnCredit, setPayOnCredit] = useState(
        localStorage.getItem("paymentMethod") === "credit"
    );

    const [address, setAddress] = useState(shippingInfo?.address);
    const [city, setCity] = useState(shippingInfo?.city);
    const [country, setCountry] = useState("IN");
    const [state, setState] = useState(shippingInfo?.state);
    const [landmark, setLandmark] = useState(shippingInfo?.landmark);
    const [pincode, setPincode] = useState(shippingInfo?.pincode);
    const [phoneNo, setPhoneNo] = useState(
        getLoggedInEmployeePhone(null, auth?.user) || shippingInfo?.phoneNo
    );
    const [orderReferenceNo, setOrderReferenceNo] = useState(storedOrderRef);
    const [availableCredit, setAvailableCredit] = useState(0);
    const [unlimitedCredit, setUnlimitedCredit] = useState(false);
    const [paying, setPaying] = useState(false);
    const [otpSent, setOtpSent] = useState(false);
    const [otp, setOtp] = useState("");
    const [otpPreview, setOtpPreview] = useState("");
    const [otpPhoneMasked, setOtpPhoneMasked] = useState("");
    const [otpRecipientName, setOtpRecipientName] = useState("");
    const [otpRecipients, setOtpRecipients] = useState([]);
    const [selectedOtpRecipient, setSelectedOtpRecipient] = useState("");
    const [sendingOtp, setSendingOtp] = useState(false);
    const [placingCreditOrder, setPlacingCreditOrder] = useState(false);
    const lastAppliedCompanyRef = useRef(null);

    const activeCompanyId =
        selectedCompany && selectedCompany !== "new" ? selectedCompany : null;
    const orderTotal = computeOrderAmountFromItems(cartItems, activeCompanyId);
    const canUseCompanyCredit =
        sales?.creditOptionEnabled &&
        !!activeCompanyId &&
        (unlimitedCredit || availableCredit > 0);
    const creditCoversOrder = unlimitedCredit || availableCredit >= orderTotal;

    const applyCompanyToShipping = (company) => {
        const defaults = getCompanyShippingDefaults(company, auth?.user);
        if (!defaults) return;
        setAddress(defaults.address);
        setCity(defaults.city);
        setState(defaults.state);
        setPincode(defaults.pincode);
        setPhoneNo(defaults.phoneNo);
        setLandmark(defaults.landmark || '');
        setCountry(defaults.country || 'IN');
        localStorage.setItem("shippingInfo", JSON.stringify(defaults));
    };

    useEffect(() => {
        if (!Array.isArray(companyDetails) || companyDetails.length === 0) return;
        if (!selectedCompany || selectedCompany === 'new') return;
        if (lastAppliedCompanyRef.current === selectedCompany) return;

        const company = companyDetails.find(
            (c) => String(c._id) === String(selectedCompany)
        );
        if (!company) return;

        lastAppliedCompanyRef.current = selectedCompany;
        applyCompanyToShipping(company);
    }, [companyDetails, selectedCompany, auth?.user?.phone, auth?.user?.email]);

    useEffect(() => {
        const employeePhone = getLoggedInEmployeePhone(null, auth?.user);
        if (employeePhone) setPhoneNo(employeePhone);
    }, [auth?.user?.phone]);

    useEffect(() => {
        const fetchCreditBalance = async () => {
            if (!auth?.token || !activeCompanyId) {
                setAvailableCredit(0);
                setUnlimitedCredit(false);
                if (payOnCredit) setPayOnCredit(false);
                return;
            }
            try {
                const { data } = await axios.get(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/credit/balance`,
                    {
                        params: { companyId: activeCompanyId, category: "Sales" },
                        headers: { Authorization: auth.token },
                    }
                );
                const balance = Number(data?.summary?.availableCredit) || 0;
                const unlimited = Boolean(data?.unlimited || data?.summary?.unlimited);
                setAvailableCredit(balance);
                setUnlimitedCredit(unlimited);
                if (!unlimited && balance <= 0 && payOnCredit) {
                    setPayOnCredit(false);
                }
            } catch (error) {
                console.error("Error fetching credit balance:", error);
                setAvailableCredit(0);
                setUnlimitedCredit(false);
                if (payOnCredit) setPayOnCredit(false);
            }
        };
        fetchCreditBalance();
    }, [auth?.token, activeCompanyId]);

    useEffect(() => {
        const loadOtpRecipients = async () => {
            setOtpSent(false);
            setOtp("");
            setOtpPreview("");
            setOtpPhoneMasked("");
            setOtpRecipientName("");
            setSelectedOtpRecipient("");

            if (!auth?.token || !activeCompanyId) {
                setOtpRecipients([]);
                return;
            }

            const fromCompany = (() => {
                const company = Array.isArray(companyDetails)
                    ? companyDetails.find((c) => String(c._id) === String(activeCompanyId))
                    : null;
                if (!company?.contactPersons?.length) return [];
                return company.contactPersons
                    .filter((p) => p?.canReceiveCreditOtp)
                    .map((p) => ({
                        name: String(p.name || "").trim(),
                        mobile: String(p.mobile || "").replace(/\D/g, "").slice(-10),
                        designation: String(p.designation || "").trim(),
                    }))
                    .filter((p) => p.name && p.mobile.length === 10);
            })();

            if (fromCompany.length) {
                setOtpRecipients(fromCompany);
                if (fromCompany.length === 1) {
                    setSelectedOtpRecipient(fromCompany[0].mobile);
                }
            }

            try {
                const { data } = await axios.get(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/credit/otp/recipients`,
                    {
                        params: { companyId: activeCompanyId },
                        headers: { Authorization: auth.token },
                    }
                );
                const recipients = Array.isArray(data?.recipients)
                    ? data.recipients.map((p) => ({
                          name: String(p.name || "").trim(),
                          mobile: String(p.mobile || "").replace(/\D/g, "").slice(-10),
                          designation: String(p.designation || "").trim(),
                      })).filter((p) => p.name && p.mobile.length === 10)
                    : [];
                setOtpRecipients(recipients);
                if (recipients.length === 1) {
                    setSelectedOtpRecipient(recipients[0].mobile);
                }
            } catch (error) {
                console.error("Error loading OTP recipients:", error);
                if (!fromCompany.length) setOtpRecipients([]);
            }
        };
        loadOtpRecipients();
    }, [auth?.token, activeCompanyId, companyDetails]);

    const validateAndStoreCheckoutInfo = () => {
        const ref = String(orderReferenceNo || "").trim();
        if (!ref) {
            toast.error("Order Reference Number is required");
            return false;
        }
        if (!phoneNo || String(phoneNo).length !== 10) {
            toast.error("Invalid Mobile Number");
            return false;
        }
        const data = {
            address: address,
            city: city,
            country: country,
            state: state,
            landmark: landmark,
            pincode: pincode,
            phoneNo: phoneNo,
        };
        localStorage.setItem("shippingInfo", JSON.stringify(data));
        localStorage.setItem("orderReferenceNo", ref);
        localStorage.setItem("paymentMethod", payOnCredit ? "credit" : "online");
        return true;
    };

    //PAYMENT USING HDFC SMARTGATEWAY
    const handlePayment = async () => {
        try {
            setPaying(true);
            const { data } = await axios.post(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/user/hdfc/session`,
                {
                    orderItems: cartItems,
                    shippingInfo: JSON.parse(localStorage.getItem("shippingInfo") || "null"),
                    orderReferenceNo: (localStorage.getItem("orderReferenceNo") || "").trim(),
                    companyId: activeCompanyId || undefined,
                    frontendURL: window.location.origin,
                    customerEmail: auth?.user?.email,
                    customerPhone: phoneNo,
                    customerName: auth?.user?.name,
                },
                {
                    headers: {
                        Authorization: auth?.token,
                    },
                }
            );
            const payUrl =
                data?.paymentUrl ||
                data?.paymentLinks?.web ||
                data?.paymentLinks?.mobile;
            if (!data?.success || !payUrl || !data?.hdfcOrderId) {
                toast.error(data?.message || "Could not start payment");
                return;
            }
            localStorage.setItem("hdfcOrderId", data.hdfcOrderId);
            localStorage.setItem("hdfcPaymentUrl", payUrl);
            localStorage.removeItem("hdfcUpiLink");
            localStorage.setItem("paymentMethod", "online");
            // Full HDFC page: card, net banking, UPI, and QR. Return URL brings the shopper back.
            window.location.assign(payUrl);
        } catch (error) {
            console.error(error);
            toast.error(error.response?.data?.message || "Could not start payment");
        } finally {
            setPaying(false);
        }
    };

    const handleMakePayment = async (e) => {
        e?.preventDefault?.();
        const ok = validateAndStoreCheckoutInfo();
        if (!ok) return;
        if (payOnCredit) {
            await handleSendCreditOtp();
            return;
        }
        await handlePayment();
    };

    const handleSendCreditOtp = async () => {
        if (!activeCompanyId) {
            toast.error("Select a company to use credit");
            return;
        }
        if (!creditCoversOrder) {
            toast.error(
                `Insufficient credit. Available: ₹${availableCredit.toLocaleString()}, order total: ₹${orderTotal.toLocaleString()}`
            );
            return;
        }
        if (!otpRecipients.length) {
            toast.error(
                "No OTP recipients configured for this company. Ask admin to enable contacts for credit OTP."
            );
            return;
        }
        if (!selectedOtpRecipient) {
            toast.error("Select who should receive the OTP");
            return;
        }
        try {
            setSendingOtp(true);
            const { data } = await axios.post(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/credit/otp/send`,
                {
                    companyId: activeCompanyId,
                    recipientMobile: selectedOtpRecipient,
                },
                { headers: { Authorization: auth?.token } }
            );
            if (!data?.success) {
                toast.error(data?.message || "Failed to send OTP");
                return;
            }
            setOtpSent(true);
            setOtp("");
            setOtpPhoneMasked(data.phoneMasked || "");
            setOtpRecipientName(data.recipientName || "");
            setOtpPreview(data.otpPreview || "");
            toast.success(data.message || "OTP sent");
        } catch (error) {
            toast.error(error.response?.data?.message || "Failed to send OTP");
        } finally {
            setSendingOtp(false);
        }
    };

    const handlePlaceCreditOrder = async () => {
        const ok = validateAndStoreCheckoutInfo();
        if (!ok) return;
        if (!payOnCredit) {
            toast.error("Select Pay on Company Credit to place this order");
            return;
        }
        if (!otp || String(otp).trim().length !== 6) {
            toast.error("Enter the 6-digit OTP sent to your mobile number");
            return;
        }

        try {
            setPlacingCreditOrder(true);
            const verifyRes = await axios.post(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/credit/otp/verify`,
                { otp: String(otp).trim() },
                { headers: { Authorization: auth?.token } }
            );
            const creditOtpToken = verifyRes.data?.creditOtpToken;
            if (!verifyRes.data?.success || !creditOtpToken) {
                toast.error(verifyRes.data?.message || "OTP verification failed");
                return;
            }

            const ref = (localStorage.getItem("orderReferenceNo") || "").trim();
            const ship = JSON.parse(localStorage.getItem("shippingInfo") || "null");
            const { data } = await axios.post(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/user/create-order`,
                {
                    orderItems: cartItems,
                    shippingInfo: ship,
                    orderReferenceNo: ref,
                    paymentMethod: "credit",
                    companyId: activeCompanyId || undefined,
                    creditOtpToken,
                },
                {
                    headers: { Authorization: auth?.token },
                    timeout: 120000,
                }
            );
            if (data?.success && data?.order?._id) {
                localStorage.setItem("skipOrderId", String(data.order._id));
                navigate("/shipping/confirm");
            } else {
                toast.error(data?.message || "Failed to place order");
            }
        } catch (error) {
            console.error(error);
            toast.error(error.response?.data?.message || "Failed to place credit order");
        } finally {
            setPlacingCreditOrder(false);
        }
    };

    return (
        <>
            <SeoData title="Corpculture — Shipping Details" />
            <main className="w-full pt-8 bg-gradient-to-br from-[#e6fbff] to-[#f7fafd] min-h-screen">
                {/* <!-- row --> */}

                <div className="flex flex-col sm:flex-row gap-6 w-full sm:w-11/12 mx-0 px-2 sm:mx-8 mt-4 overflow-hidden">
                    {/* <!-- cart column --> */}
                    <div className="flex-1">
                        {/* <Stepper activeStep={1}> */}
                        <div className="w-full px-4 sm:px-0 bg-white py-8 rounded-2xl shadow-lg">
                            <h2 className="text-2xl font-bold text-gray-800 mb-6 px-2">Shipping Details</h2>
                            <form
                                onSubmit={handleMakePayment}
                                autoComplete="off"
                                className="flex flex-col justify-start gap-4 w-full sm:w-3/4 mx-1 sm:mx-8 my-4"
                            >
                                <TextField
                                    value={orderReferenceNo}
                                    onChange={(e) => setOrderReferenceNo(e.target.value)}
                                    fullWidth
                                    label="Order Reference Number"
                                    variant="outlined"
                                    required
                                    placeholder="Enter reference number given by customer"
                                    InputProps={{
                                        className: "rounded-lg"
                                    }}
                                />
                                <TextField
                                    value={address}
                                    onChange={(e) => setAddress(e.target.value)}
                                    fullWidth
                                    label="Address"
                                    variant="outlined"
                                    required
                                    InputProps={{
                                        className: "rounded-lg"
                                    }}
                                />

                                <div className="flex gap-6">
                                    <TextField
                                        value={pincode}
                                        onChange={(e) =>
                                            setPincode(e.target.value)
                                        }
                                        type="number"
                                        label="Pincode"
                                        fullWidth
                                        variant="outlined"
                                        required
                                        InputProps={{
                                            className: "rounded-lg"
                                        }}
                                    />
                                    <TextField
                                        value={phoneNo}
                                        onChange={(e) =>
                                            setPhoneNo(e.target.value)
                                        }
                                        type="number"
                                        label="Phone No"
                                        fullWidth
                                        variant="outlined"
                                        required
                                        InputProps={{
                                            className: "rounded-lg"
                                        }}
                                    />
                                </div>

                                <div className="flex gap-6">
                                    <TextField
                                        value={city}
                                        onChange={(e) =>
                                            setCity(e.target.value)
                                        }
                                        label="City"
                                        fullWidth
                                        variant="outlined"
                                        required
                                        InputProps={{
                                            className: "rounded-lg"
                                        }}
                                    />
                                    <TextField
                                        label="Landmark (Optional)"
                                        value={landmark}
                                        onChange={(e) =>
                                            setLandmark(e.target.value)
                                        }
                                        fullWidth
                                        variant="outlined"
                                        InputProps={{
                                            className: "rounded-lg"
                                        }}
                                    />
                                </div>

                                <div className="flex gap-6">
                                    <FormControl fullWidth>
                                        <InputLabel id="country-select">
                                            Country
                                        </InputLabel>
                                        <Select
                                            labelId="country-select"
                                            id="country-select"
                                            defaultValue={country}
                                            disabled
                                            label="Country"
                                            // onChange={(e) => setCountry(e.target.value)}
                                            className="rounded-lg"
                                        >
                                            <MenuItem value={"IN"}>
                                                India
                                            </MenuItem>
                                        </Select>
                                    </FormControl>

                                    <FormControl
                                        fullWidth
                                        disabled={country ? false : true}
                                    >
                                        <InputLabel id="state-select">
                                            State
                                        </InputLabel>
                                        <Select
                                            labelId="state-select"
                                            id="state-select"
                                            value={state}
                                            label="State"
                                            onChange={(e) =>
                                                setState(e.target.value)
                                            }
                                            required
                                            className="rounded-lg"
                                        >
                                            {states?.map((item) => (
                                                <MenuItem
                                                    key={item.code}
                                                    value={item.code}
                                                >
                                                    {item.name}
                                                </MenuItem>
                                            ))}
                                        </Select>
                                    </FormControl>
                                </div>

                                {canUseCompanyCredit && (
                                    <div className="mt-4 p-4 rounded-lg border border-[#019ee3]/30 bg-[#e6fbff]/50">
                                        <label className="flex items-center gap-2 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={payOnCredit}
                                                onChange={(e) => {
                                                    setPayOnCredit(e.target.checked);
                                                    setOtpSent(false);
                                                    setOtp("");
                                                    setOtpPreview("");
                                                    setOtpPhoneMasked("");
                                                    setOtpRecipientName("");
                                                }}
                                                disabled={!creditCoversOrder}
                                                className="w-4 h-4"
                                            />
                                            <span className="text-gray-700 font-medium">
                                                {sales?.creditLabel || "Pay on Company Credit"}
                                            </span>
                                        </label>
                                        <p className="text-sm text-gray-600 mt-2">
                                            Available credit:{" "}
                                            <span className="font-semibold text-[#019ee3]">
                                                {unlimitedCredit
                                                    ? "Unlimited"
                                                    : `₹${availableCredit.toLocaleString()}`}
                                            </span>
                                        </p>
                                        {!creditCoversOrder && (
                                            <p className="text-sm text-red-600 mt-1">
                                                Order total (₹{orderTotal.toLocaleString()}) exceeds available credit.
                                            </p>
                                        )}
                                        {payOnCredit && (
                                            <div className="mt-3">
                                                <p className="text-sm font-medium text-gray-700 mb-2">
                                                    Send OTP to
                                                </p>
                                                {!otpRecipients.length ? (
                                                    <p className="text-sm text-red-600">
                                                        No contacts are enabled to receive credit OTP for this company.
                                                        Ask admin to select recipients on the company profile.
                                                    </p>
                                                ) : (
                                                    <div className="flex flex-col gap-2">
                                                        {otpRecipients.map((person) => (
                                                            <label
                                                                key={person.mobile}
                                                                className="flex items-start gap-2 cursor-pointer rounded-md border border-gray-200 px-3 py-2 hover:border-[#019ee3]/60"
                                                            >
                                                                <input
                                                                    type="radio"
                                                                    name="creditOtpRecipient"
                                                                    checked={selectedOtpRecipient === person.mobile}
                                                                    onChange={() => {
                                                                        setSelectedOtpRecipient(person.mobile);
                                                                        setOtpSent(false);
                                                                        setOtp("");
                                                                        setOtpPreview("");
                                                                        setOtpPhoneMasked("");
                                                                        setOtpRecipientName("");
                                                                    }}
                                                                    className="mt-1"
                                                                />
                                                                <span className="text-sm text-gray-700">
                                                                    <span className="font-medium">{person.name}</span>
                                                                    <span className="block text-gray-500">
                                                                        {person.mobile}
                                                                        {person.designation
                                                                            ? ` · ${person.designation}`
                                                                            : ""}
                                                                    </span>
                                                                </span>
                                                            </label>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                        {payOnCredit && otpSent && (
                                            <div className="mt-3 flex flex-col gap-2">
                                                <TextField
                                                    value={otp}
                                                    onChange={(e) =>
                                                        setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                                                    }
                                                    label="Enter OTP"
                                                    variant="outlined"
                                                    size="small"
                                                    inputProps={{ inputMode: "numeric", maxLength: 6 }}
                                                />
                                                {otpPhoneMasked ? (
                                                    <p className="text-xs text-gray-500">
                                                        OTP sent to{" "}
                                                        {otpRecipientName
                                                            ? `${otpRecipientName} (${otpPhoneMasked})`
                                                            : otpPhoneMasked}
                                                    </p>
                                                ) : null}
                                                {otpPreview ? (
                                                    <p className="text-xs text-amber-700">
                                                        SMS API is not configured yet. OTP: {otpPreview}
                                                    </p>
                                                ) : null}
                                                <button
                                                    type="button"
                                                    onClick={handleSendCreditOtp}
                                                    disabled={sendingOtp || !selectedOtpRecipient}
                                                    className="text-sm text-[#019ee3] font-medium text-left"
                                                >
                                                    {sendingOtp ? "Sending OTP..." : "Resend OTP"}
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {!activeCompanyId && sales?.creditOptionEnabled && (
                                    <p className="text-sm text-gray-500 mt-4">
                                        Select your company in profile to pay with company credit.
                                    </p>
                                )}

                                {payOnCredit ? (
                                    otpSent ? (
                                        <button
                                            type="button"
                                            onClick={handlePlaceCreditOrder}
                                            disabled={placingCreditOrder}
                                            className="bg-gray-900 hover:bg-gray-800 w-full sm:w-[40%] mt-6 py-4 px-2 text-lg font-bold text-white shadow-lg rounded-xl uppercase outline-none transition disabled:opacity-60"
                                        >
                                            {placingCreditOrder ? "Placing Order..." : "Verify OTP & Place Order"}
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={async () => {
                                                const ok = validateAndStoreCheckoutInfo();
                                                if (!ok) return;
                                                await handleSendCreditOtp();
                                            }}
                                            disabled={
                                                sendingOtp ||
                                                !otpRecipients.length ||
                                                !selectedOtpRecipient
                                            }
                                            className="bg-gray-900 hover:bg-gray-800 w-full sm:w-[40%] mt-6 py-4 px-2 text-lg font-bold text-white shadow-lg rounded-xl uppercase outline-none transition disabled:opacity-60"
                                        >
                                            {sendingOtp ? "Sending OTP..." : "Send OTP & Use Credit"}
                                        </button>
                                    )
                                ) : (
                                    <button
                                        type="submit"
                                        disabled={paying}
                                        className="bg-gradient-to-r from-[#fb641b] to-[#ff9f00] hover:from-[#ff7f54] hover:to-[#ffe066] w-full sm:w-[40%] mt-6 py-4 px-2 text-lg font-bold text-white shadow-lg rounded-xl uppercase outline-none transition disabled:opacity-60"
                                    >
                                        {paying ? "Starting Payment..." : "Make Payment"}
                                    </button>
                                )}
                            </form>
                        </div>
                        {/* </Stepper> */}
                    </div>

                    <PriceCard cartItems={cartItems} />
                </div>
            </main>
        </>
    );
};

export default Shipping;
