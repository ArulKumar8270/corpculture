/* eslint-disable no-unused-vars */
import CartItem from "./CartItem";
import EmptyCart from "./EmptyCart";
import { useCart } from "../../../context/cart";
import SaveForLater from "./SaveForLater";
import ScrollToTopOnRouteChange from "./../../../utils/ScrollToTopOnRouteChange";
import SeoData from "../../../SEO/SeoData";
import PriceCard from "./PriceCard";
import { useAuth } from "../../../context/auth";
import axios from "axios";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
// Import the CompanyRegistrationForm component
import CompanyRegistrationForm from '../CompanyRegistration/CompanyRegistrationForm'; // {{ edit_1 }}
import {
    downloadQuotation,
    getQuotationDownloadUrl,
} from "../../../utils/quotationDownload";


const Cart = () => {
    const { auth, isCompanyEnabled, setSelectedCompany, companyDetails, setRefetch, refetch, selectedCompany } = useAuth();
    const [cartItems, setCartItems, , , saveLaterItems] = useCart();
    const navigate = useNavigate();
    // Sample data for existing users

    // State for selected users and new emails
    const [selectedUserIds, setSelectedUserIds] = useState([]);
    const [newUserEmail, setNewUserEmail] = useState("");
    const [newUserPhone, setNewUserPhone] = useState("");
    const [newUserName, setNewUserName] = useState("");
    const [newUserDesignation, setNewUserDesignation] = useState("");
    const [newUserDob, setNewUserDob] = useState("");
    const [additionalEmails, setAdditionalEmails] = useState([]);
    const [existingUsers, setExistingUsers] = useState([]); // {{ edit_7 }}
    const [isLoading, setIsLoading] = useState(false);
    // State to control the visibility of the company registration modal
    const [showCompanyModal, setShowCompanyModal] = useState(false); // {{ edit_2 }}
    const [quotations, setQuotations] = useState([]);
    const [quotationLoadingId, setQuotationLoadingId] = useState("");

    useEffect(() => {
        setRefetch(!refetch)
    }, [])

    useEffect(() => {
        if (selectedCompany !== "new") {
            getCompanyUsers()
        } else {
            setShowCompanyModal(true)
        }
    }, [selectedCompany, isLoading, isCompanyEnabled, companyDetails, refetch])

    useEffect(() => {
        try {
            const stored = JSON.parse(localStorage.getItem("quotationSendTo") || "[]");
            if (Array.isArray(stored) && stored.length) {
                setSelectedUserIds(stored.map((email) => String(email)));
            }
        } catch {
            // ignore invalid stored recipients
        }
    }, []);

    useEffect(() => {
        localStorage.setItem("quotationSendTo", JSON.stringify(selectedUserIds));
    }, [selectedUserIds]);

    useEffect(() => {
        const fetchQuotations = async () => {
            if (!auth?.token) {
                setQuotations([]);
                return;
            }
            try {
                const res = await axios.get(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/my-quotations`,
                    { headers: { Authorization: auth.token } }
                );
                setQuotations(res.data?.quotations || []);
            } catch (error) {
                console.error("Error fetching quotations:", error);
            }
        };
        fetchQuotations();
    }, [auth?.token])

    const getCompanyUsers = async () => {
        try {
            // 1. Check for user's company details
            // You need a backend endpoint that returns the company details for the logged-in user
            const companyResponse = companyDetails?.filter((company) => company._id === selectedCompany);
            // Assuming the backend returns company data if it exists, or null/empty if not found
            if (companyResponse?.length > 0) {
                setExistingUsers(companyResponse[0].contactPersons.map((user) => ({
                    mobile: user.mobile,
                    email: user.email,
                    name: user.name,
                    designation: user.designation || '',
                    dob: user.dob || '',
                })));
            }
        } catch (error) {
            console.error("Error fetching company details:", error);
        }
    }


    const handleRemoveEmail = (email) => {
        setAdditionalEmails(additionalEmails.filter((e) => e !== email));
    };

    const placeOrderHandler = async () => {
        if (!auth?.user || !auth?.token) {
            alert("Please log in to place an order.");
            navigate("/login");
            return;
        }
        if (isCompanyEnabled) {
            if (!selectedCompany || selectedCompany === "new") {
                toast.error("Please select a company from the header before placing an order.");
                return;
            }
        }
        const wantsQuotation = cartItems?.some((item) => item?.sendInvoice);
        const recipients = [...new Set([...(selectedUserIds || []), ...(additionalEmails || [])])];
        if (wantsQuotation && isCompanyEnabled && recipients.length === 0) {
            toast.error("Select at least one user to send the quotation.");
            return;
        }
        localStorage.setItem("quotationSendTo", JSON.stringify(recipients));
        navigate("/shipping");
    };

    const handleDownloadQuotation = async (quotation) => {
        const quotationId = quotation?._id;
        if (!quotationId) return;
        setQuotationLoadingId(quotationId);
        try {
            const res = await axios.post(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/my-quotations/${quotationId}/prepare-download`,
                {},
                { headers: { Authorization: auth.token } }
            );
            const downloadUrl = res.data?.downloadUrl || getQuotationDownloadUrl(quotation);
            const source = await downloadQuotation(quotation, downloadUrl);
            toast.success(source === "cloud" ? "Quotation downloaded." : "Quotation PDF downloaded.");
        } catch (error) {
            toast.error(error.response?.data?.message || error.message || "Failed to download quotation.");
        } finally {
            setQuotationLoadingId("");
        }
    };

    // Function to close the modal
    const handleCloseCompanyModal = () => { // {{ edit_4 }}
        setShowCompanyModal(false);
        setSelectedCompany("");
        // Optionally, refetch cart items or company details after closing if needed
        // fetchCartItems();
        // checkCompanyDetails(); // You might want a separate function for this
    }; // {{ edit_4 }}

    const addNewUser = async () => {
        const newUserPrams = {
            name: newUserName,
            email: newUserEmail,
            password: newUserEmail,
            phone: newUserPhone,
            isSeller: false,
            // address: auth?.user?.address, // Removed as serviceDeliveryAddresses will handle it
            companyId: selectedCompany,
            parentId: auth?.user?._id,
            serviceDeliveryAddresses: auth?.user?.address ? [{ address: auth.user.address, pincode: "000000" }] : [], // Using auth.user.address and a placeholder pincode
        };
        let companyPaylod = {
            contactPersons: [...existingUsers, { 
                name: newUserName, 
                mobile: newUserPhone, 
                email: newUserEmail,
                designation: newUserDesignation,
                dob: newUserDob
            }],
        }
        setIsLoading(true);
        try {
            const response = await axios.post(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/auth/register`, newUserPrams
            );

            // Only attempt to update company if a company is selected (and not "new") and company account is enabled
            if (isCompanyEnabled && selectedCompany && selectedCompany !== "new") {
                await axios.put(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/company/update/${selectedCompany}`,
                    companyPaylod, // Use companyPaylod here
                    {
                        headers: {
                            Authorization: auth.token,
                        },
                    }
                );
            }

            setNewUserEmail("");
            setNewUserName("");
            setNewUserPhone("");
            setNewUserDesignation("");
            setNewUserDob("");
            setIsLoading(false);
            setRefetch(true)
            // Email already registered
            if (response.status === 200) { // Assuming 200 for existing user
                alert("Email is already registered! Please Login...");
            } else if (response.status === 201) { // Assuming 201 for new user created
                toast.success("New user registered successfully!");
            }
        } catch (error) {
            setIsLoading(false);
            console.error("Error:", error);
            if (error.response) {
                toast.error(error.response.data.message || "Something went wrong!");
            } else {
                toast.error("An unexpected error occurred.");
            }
        }
    }

    return (
        <>
            <ScrollToTopOnRouteChange />
            <SeoData title="Shopping Cart | Flipkart.com" />
            <main className="w-full pt-5 bg-gradient-to-br from-[#e6fbff] to-[#f7fafd] min-h-screen">
                {/* <!-- row --> */}
                <div className="flex flex-col sm:flex-row gap-6 w-full sm:w-11/12 mt-0 sm:mt-4 m-auto">
                    {/* <!-- cart column --> */}
                    <div className="flex-1">
                        {/* <!-- cart items container --> */}
                        <div className="flex flex-col rounded-2xl shadow-lg bg-white">
                            <span className="font-semibold text-xl px-4 sm:px-8 py-5 border-b rounded-t-2xl bg-gradient-to-r from-[#019ee3] to-[#afcb09] text-white">
                                My Cart ({cartItems?.length})
                            </span>
                            {cartItems?.length === 0 ? (
                                <EmptyCart />
                            ) : (
                                cartItems?.map((item, i) => (
                                    <CartItem
                                        product={item}
                                        inCart={true}
                                        key={i}
                                    />
                                ))
                            )}
                            {/* <!-- place order btn --> */}
                            {auth?.user &&
                                <div className="flex flex-col gap-4 sticky bottom-0 left-0 bg-white rounded-b-2xl border-t px-4 py-3">
                                    {/* Select existing users */}
                                    {isCompanyEnabled && <>
                                        <label className="font-semibold text-sm mb-1">Send Quotation To Existing Users:</label>
                                        <div className="flex flex-wrap gap-3 mb-2">
                                            {existingUsers?.map((user) => (
                                                <label
                                                    key={user.id}
                                                    className="flex items-center gap-2 bg-blue-50 px-3 py-2 rounded-lg border border-blue-200 cursor-pointer"
                                                >
                                                    <input
                                                        type="checkbox"
                                                        value={String(user.email)}
                                                        checked={selectedUserIds.includes(String(user.email))}
                                                        onChange={(e) => {
                                                            if (e.target.checked) {
                                                                setSelectedUserIds([...selectedUserIds, String(user.email)]);
                                                            } else {
                                                                setSelectedUserIds(selectedUserIds.filter(id => id !== String(user.email)));
                                                            }
                                                        }}
                                                        className="accent-primaryBlue"
                                                    />
                                                    <span className="text-gray-700 font-medium">{user.email}</span>
                                                </label>
                                            ))}
                                        </div>
                                        {/* Show selected users as chips */}
                                        <div className="flex flex-wrap gap-2 mb-2">
                                            {selectedUserIds?.map((id) => {
                                                const user = existingUsers?.find(u => String(u.email) === id);
                                                return user ? (
                                                    <span
                                                        key={user.email}
                                                        className="bg-primaryBlue/10 text-primaryBlue px-3 py-1 rounded-full flex items-center gap-2 text-sm font-semibold"
                                                    >
                                                        {user.email}
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setSelectedUserIds(selectedUserIds.filter(uid => uid !== id))
                                                            }
                                                            className="text-red-500 font-bold ml-1 hover:text-red-700"
                                                        >
                                                            ×
                                                        </button>
                                                    </span>
                                                ) : null;
                                            })}
                                        </div>
                                        {/* Add new user emails */}
                                        <label className="font-semibold text-sm mb-1">Add New User Email(s):</label>
                                        <div className="flex flex-col gap-2 mb-2">
                                            <div className="flex gap-2">
                                                <input
                                                    type="text"
                                                    value={newUserName}
                                                    onChange={(e) => setNewUserName(e.target.value)}
                                                    placeholder="Enter Name"
                                                    className="border rounded-lg p-2 flex-1"
                                                />
                                                <input
                                                    type="email"
                                                    value={newUserEmail}
                                                    onChange={(e) => setNewUserEmail(e.target.value)}
                                                    placeholder="Enter email"
                                                    className="border rounded-lg p-2 flex-1"
                                                />
                                                <input
                                                    type="tel"
                                                    value={newUserPhone}
                                                    onChange={(e) => setNewUserPhone(e.target.value)}
                                                    placeholder="Enter Phone"
                                                    className="border rounded-lg p-2 flex-1"
                                                />
                                            </div>
                                            <div className="flex gap-2">
                                                <input
                                                    type="text"
                                                    value={newUserDesignation}
                                                    onChange={(e) => setNewUserDesignation(e.target.value)}
                                                    placeholder="Enter Designation"
                                                    className="border rounded-lg p-2 flex-1"
                                                />
                                                <input
                                                    type="date"
                                                    value={newUserDob}
                                                    onChange={(e) => setNewUserDob(e.target.value)}
                                                    placeholder="Date of Birth"
                                                    className="border rounded-lg p-2 flex-1"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={addNewUser}
                                                    className="bg-primaryBlue text-white px-4 py-2 rounded-lg font-semibold"
                                                >
                                                    Add
                                                </button>
                                            </div>
                                        </div>
                                        {/* Show added emails as chips */}
                                        <div className="flex flex-wrap gap-2 mb-2">
                                            {additionalEmails.map((email) => (
                                                <span
                                                    key={email}
                                                    className="bg-blue-100 text-blue-700 px-3 py-1 rounded-full flex items-center gap-2"
                                                >
                                                    {email}
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveEmail(email)}
                                                        className="text-red-500 font-bold ml-1"
                                                    >
                                                        ×
                                                    </button>
                                                </span>
                                            ))}
                                        </div>
                                    </>}
                                    <button
                                        onClick={placeOrderHandler}
                                        disabled={cartItems.length < 1}
                                        className={`transition-all duration-200 ${cartItems.length < 1
                                            ? "hidden"
                                            : "bg-gradient-to-r from-[#fb641b] to-[#ff9f00] hover:from-[#ff7f54] hover:to-[#ffe066]"
                                            } w-full sm:w-1/3 mx-auto my-2 py-4 font-bold text-lg text-white shadow-lg rounded-xl uppercase tracking-wide`}
                                    >
                                        PLACE ORDER
                                    </button>
                                </div>}
                            {/* <!-- place order btn --> */}
                        </div>
                        {/* <!-- cart items container --> */}

                        {auth?.user && (
                            <div className="flex flex-col mt-7 rounded-2xl shadow-lg bg-white">
                                <span className="font-semibold text-xl px-4 sm:px-8 py-5 border-b rounded-t-2xl bg-gradient-to-r from-[#019ee3] to-[#afcb09] text-white">
                                    Quotations ({quotations.length})
                                </span>
                                {quotations.length === 0 ? (
                                    <div className="text-center text-gray-400 py-8">
                                        No quotations yet. Select users and place an order with quotation to receive one.
                                    </div>
                                ) : (
                                    <div className="divide-y">
                                        {quotations.map((quotation) => (
                                            <div
                                                key={quotation._id}
                                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-8 py-4"
                                            >
                                                <div className="flex flex-col gap-1">
                                                    <p className="font-semibold text-gray-800">
                                                        {quotation.reference || quotation.orderId?.orderReferenceNo || "Quotation"}
                                                    </p>
                                                    <p className="text-sm text-gray-500">
                                                        {quotation.quotationDate || quotation.createdAt
                                                            ? new Date(quotation.quotationDate || quotation.createdAt).toLocaleDateString()
                                                            : ""}
                                                        {quotation.grandTotal != null
                                                            ? ` · ₹${Number(quotation.grandTotal).toLocaleString()}`
                                                            : ""}
                                                    </p>
                                                    <p className="text-xs text-gray-500">
                                                        Sent to: {(quotation.sendTo || [])
                                                            .map((person) => person?.email || person)
                                                            .filter(Boolean)
                                                            .join(", ") || "—"}
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDownloadQuotation(quotation)}
                                                    disabled={quotationLoadingId === quotation._id}
                                                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#019ee3] to-[#afcb09] text-white font-semibold shadow disabled:opacity-60"
                                                >
                                                    {quotationLoadingId === quotation._id ? "Preparing…" : "Download"}
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* <!-- saved for later items container --> */}
                        <div className="flex flex-col mt-7 rounded-2xl shadow-lg bg-white mb-8">
                            <span className="font-semibold text-xl px-4 sm:px-8 py-5 border-b rounded-t-2xl bg-gradient-to-r from-[#019ee3] to-[#afcb09] text-white">
                                Saved For Later ({saveLaterItems?.length})
                            </span>
                            {saveLaterItems?.length === 0 ? (
                                <div className="text-center text-gray-400 py-8">No items saved for later.</div>
                            ) : (
                                saveLaterItems?.map((item, i) => (
                                    <SaveForLater product={item} key={i} />
                                ))
                            )}
                        </div>
                        {/* <!-- saved for later container --> */}
                    </div>
                    {/* <!-- cart column --> */}

                    <PriceCard cartItems={cartItems} />
                </div>
                {/* <!-- row --> */}
            </main>

            {/* Company Registration Modal */}
            {showCompanyModal ? ( // {{ edit_5 }}
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4 w-full h-full">
                    <div className="bg-white rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto relative">
                        {/* Close button */}
                        <button
                            onClick={handleCloseCompanyModal}
                            className="absolute top-3 right-3 text-gray-600 hover:text-gray-900 text-2xl font-bold"
                        >
                            &times;
                        </button>
                        {/* Render the Company Registration Form */}
                        <CompanyRegistrationForm onClose={handleCloseCompanyModal} />
                    </div>
                </div>
            ) : null} {/* {{ edit_5 }} */}
        </>
    );
};

export default Cart;
