import { useAuth } from "../../context/auth";
import { Link, NavLink, useNavigate } from "react-router-dom";
import PersonIcon from "@mui/icons-material/Person";
import BarChartIcon from "@mui/icons-material/BarChart";
import PowerSettingsNewIcon from "@mui/icons-material/PowerSettingsNew";
import { GiCrossMark } from "react-icons/gi";
import SupportAgentIcon from '@mui/icons-material/SupportAgent'; // Import an icon for services
import ShoppingBagIcon from '@mui/icons-material/ShoppingBag'; // Import icon for Orders
import MenuBookIcon from '@mui/icons-material/MenuBook'; // Import icon for Menu (not used in new structure, but kept if needed elsewhere)
import FlagIcon from '@mui/icons-material/Flag'; // Import icon for Mission (not used in new structure, but kept if needed elsewhere)
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'; // Import icon for expand/collapse
import HomeWorkIcon from '@mui/icons-material/HomeWork'; // Import icon for Rental
import ReceiptIcon from '@mui/icons-material/Receipt'; // Import icon for Invoice
import UploadFileIcon from '@mui/icons-material/UploadFile'; // Import icon for Upload Invoice
import AssessmentIcon from '@mui/icons-material/Assessment'; // Import icon for Reports
import StoreIcon from '@mui/icons-material/Store'; // Import icon for Vendor
import SettingsIcon from '@mui/icons-material/Settings'; // Import icon for Other Settings
import InboxIcon from '@mui/icons-material/Inbox';
import { useState, useEffect } from 'react'; // {{ edit_1 }} Added useEffect
import axios from 'axios'; // {{ edit_1 }} Added axios

const AdminMenu = ({ toggleMenu }) => {
    const { auth, setAuth, LogOut, userPermissions } = useAuth();
    const navigate = useNavigate();
    const handleLogout = () => {
        navigate("/");
        LogOut();
    };
    const scrollToTop = () => {
        window.scrollTo({
            top: 0,
            behavior: "smooth",
        });
    };


    // State to manage expanded sections
    const [expandedSections, setExpandedSections] = useState({
        account: false, // Start with Account Settings expanded
        dashboard: false, // Start with Admin Dashboard expanded
        sales: false, // New section, default to collapsed
        service: false, // New section, default to collapsed
        rental: false, // New section, default to collapsed
        reports: false, // New section, default to collapsed
        vendor: false, // New section, default to collapsed
        otherSettings: true, // New section, default to collapsed
        engagement: true,
    });

    const [smsCredits, setSmsCredits] = useState(null);
    const [recordCounts, setRecordCounts] = useState({
        serviceEnquiries: 0,
        serviceProduct: 0,
        serviceInvoice: 0,
        serviceQuotation: 0,
        salesInvoice: 0,
        salesQuotation: 0,
        serviceReport: 0,
        serviceGatePass: 0,
        serviceDeliveryChallan: 0,
        serviceReturnableChallan: 0,
        rentalEnquiries: 0,
        rentalProduct: 0,
        rentalInvoice: 0,
        rentalQuotation: 0,
        rentalReport: 0,
        rentalGatePass: 0,
        rentalDeliveryChallan: 0,
        rentalReturnableChallan: 0,
    });

    useEffect(() => {
        const fetchSmsCredits = async () => {
            if (!auth?.token) return;
            try {
                const { data } = await axios.get(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/credit/sms-credits`,
                    { headers: { Authorization: auth.token } }
                );
                if (data?.success && data.credits != null) {
                    setSmsCredits(data.credits);
                }
            } catch (err) {
                console.error('Error fetching SMS credits:', err);
            }
        };
        fetchSmsCredits();
    }, [auth?.token]);

    useEffect(() => {
        const fetchRecordCounts = async () => {
            if (!auth?.user || !auth?.token) {
                // Do not fetch if user is not authenticated or token is missing
                return;
            }

            const config = {
                headers: {
                    Authorization: auth.token,
                },
            };

            try {
                // Fetch Service Enquiries count
                const serviceEnquiriesUrl = `${import.meta.env.VITE_SERVER_URL}/api/v1/service/${auth?.user?.role === 3 ? `assignedTo/${auth?.user?._id}` : "all"}`;
                const serviceEnquiriesRes = await axios.get(serviceEnquiriesUrl, config);
                const serviceEnquiriesCount = serviceEnquiriesRes.data.services?.length;

                // Fetch Service Products count
                const serviceProductUrl = `${import.meta.env.VITE_SERVER_URL}/api/v1/service-products`;
                const serviceProductRes = await axios.get(serviceProductUrl, config);
                const serviceProductCount = serviceProductRes?.data?.serviceProducts?.length;

                // Fetch Service Invoices count
                let serviceInvoiceRes;
                if (auth?.user?.role === 3) {
                    const serviceInvoiceUrl = `${import.meta.env.VITE_SERVER_URL}/api/v1/service-invoice/assignedTo/${auth?.user?._id}/invoice`;
                    serviceInvoiceRes = await axios.get(serviceInvoiceUrl, config);
                } else {
                    const serviceInvoiceUrl = `${import.meta.env.VITE_SERVER_URL}/api/v1/service-invoice/all`;
                    serviceInvoiceRes = await axios.post(serviceInvoiceUrl, { invoiceType: "invoice", tdsAmount: { $eq: null }, status: { $ne: "Paid" }, page: 1, limit: 10000 }, config);
                }
                const serviceInvoiceCount = serviceInvoiceRes.data?.serviceInvoices?.length;

                // Fetch Service Quotation count
                let quotationInvoiceRes;
                if (auth?.user?.role === 3) {
                    const quotationInvoiceUrl = `${import.meta.env.VITE_SERVER_URL}/api/v1/service-invoice/assignedTo/${auth?.user?._id}/quotation`;
                    quotationInvoiceRes = await axios.get(quotationInvoiceUrl, config);
                } else {
                    const quotationInvoiceUrl = `${import.meta.env.VITE_SERVER_URL}/api/v1/service-invoice/all`;
                    quotationInvoiceRes = await axios.post(quotationInvoiceUrl, { invoiceType: "quotation", page: 1, limit: 10000 }, config);
                }
                const quotationInvoiceCount = quotationInvoiceRes.data?.serviceInvoices?.length;

                let salesInvoiceRes;
                if (auth?.user?.role === 3) {
                    salesInvoiceRes = await axios.post(
                        `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/assignedTo/${auth?.user?._id}/invoice`,
                        {},
                        config
                    );
                } else {
                    salesInvoiceRes = await axios.post(
                        `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/all`,
                        { invoiceType: "invoice", tdsAmount: { $eq: null }, status: { $ne: "Paid" }, page: 1, limit: 10000 },
                        config
                    );
                }
                const salesInvoiceCount = salesInvoiceRes.data?.salesInvoices?.length;

                let salesQuotationRes;
                if (auth?.user?.role === 3) {
                    salesQuotationRes = await axios.post(
                        `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/assignedTo/${auth?.user?._id}/quotation`,
                        {},
                        config
                    );
                } else {
                    salesQuotationRes = await axios.post(
                        `${import.meta.env.VITE_SERVER_URL}/api/v1/sales-invoice/all`,
                        { invoiceType: "quotation", page: 1, limit: 10000 },
                        config
                    );
                }
                const salesQuotationCount = salesQuotationRes.data?.salesInvoices?.length;

                // Fetch Service Reports count (match serviceReportlist: reportType Service_Report)
                const serviceReportQuery = new URLSearchParams({
                    reportType: 'Service_Report',
                    page: '1',
                    limit: '1',
                }).toString();
                const serviceReportUrl =
                    auth?.user?.role === 3
                        ? `${import.meta.env.VITE_SERVER_URL}/api/v1/report/getByassigned/${auth?.user?._id}/Service_Report?${serviceReportQuery}`
                        : `${import.meta.env.VITE_SERVER_URL}/api/v1/report/Service_Report?${serviceReportQuery}`;
                const serviceReportRes = await axios.get(serviceReportUrl, config);
                const serviceReportCount =
                    serviceReportRes.data?.totalCount ?? serviceReportRes.data?.reports?.length ?? 0;

                const serviceGatePassQuery = new URLSearchParams({
                    reportType: 'Service_Gate_Pass',
                    page: '1',
                    limit: '1',
                }).toString();
                const serviceGatePassUrl =
                    auth?.user?.role === 3
                        ? `${import.meta.env.VITE_SERVER_URL}/api/v1/report/getByassigned/${auth?.user?._id}/Service_Gate_Pass?${serviceGatePassQuery}`
                        : `${import.meta.env.VITE_SERVER_URL}/api/v1/report/Service_Gate_Pass?${serviceGatePassQuery}`;
                const serviceGatePassRes = await axios.get(serviceGatePassUrl, config);
                const serviceGatePassCount =
                    serviceGatePassRes.data?.totalCount ?? serviceGatePassRes.data?.reports?.length ?? 0;

                const fetchDocCount = async (reportTypeKey) => {
                    const q = new URLSearchParams({ reportType: reportTypeKey, page: '1', limit: '1' }).toString();
                    const url =
                        auth?.user?.role === 3
                            ? `${import.meta.env.VITE_SERVER_URL}/api/v1/report/getByassigned/${auth?.user?._id}/${reportTypeKey}?${q}`
                            : `${import.meta.env.VITE_SERVER_URL}/api/v1/report/${reportTypeKey}?${q}`;
                    const res = await axios.get(url, config);
                    return res.data?.totalCount ?? res.data?.reports?.length ?? 0;
                };

                const [
                    serviceDeliveryChallanCount,
                    serviceReturnableChallanCount,
                ] = await Promise.all([
                    fetchDocCount('Service_Delivery_Challan'),
                    fetchDocCount('Service_Returnable_Challan'),
                ]);

                // Fetch Rental Enquiries count
                const rentalEnquiriesUrl = `${import.meta.env.VITE_SERVER_URL}/api/v1/rental/${auth?.user?.role === 3 ? `assignedTo/${auth?.user?._id}` : "all"}`;
                const rentalEnquiriesRes = await axios.get(rentalEnquiriesUrl, config);
                const rentalEnquiriesCount = rentalEnquiriesRes.data.rental?.length;

                // Fetch Rental Products count
                const rentalProductUrl = `${import.meta.env.VITE_SERVER_URL}/api/v1/rental-products`;
                const rentalProductRes = await axios.get(rentalProductUrl, config);
                const rentalProductCount = rentalProductRes?.data?.rentalProducts?.length;



                // Fetch Service Invoices count
                let rentalInvoiceRes;
                if (auth?.user?.role === 3) {
                    const rantalInvoiceUrl = `${import.meta.env.VITE_SERVER_URL}/api/v1/rental-payment/assignedTo/${auth?.user?._id}/invoice`;
                    rentalInvoiceRes = await axios.get(rantalInvoiceUrl, config);
                } else {
                    const rantalInvoiceUrl = `${import.meta.env.VITE_SERVER_URL}/api/v1/rental-payment/all`;
                    rentalInvoiceRes = await axios.post(rantalInvoiceUrl, { invoiceType: "invoice", tdsAmount: { $eq: null }, status: { $ne: "Paid" }, page: 1, limit: 10000 }, config);
                }
                const rentalInvoiceCount = rentalInvoiceRes.data?.entries?.length;

                // Fetch Service Quotation count
                let rentalQuotationRes;
                if (auth?.user?.role === 3) {
                    const quotationInvoiceUrl = `${import.meta.env.VITE_SERVER_URL}/api/v1/rental-payment/assignedTo/${auth?.user?._id}/quotation`;
                    rentalQuotationRes = await axios.get(quotationInvoiceUrl, config);
                } else {
                    const quotationInvoiceUrl = `${import.meta.env.VITE_SERVER_URL}/api/v1/rental-payment/all`;
                    rentalQuotationRes = await axios.post(quotationInvoiceUrl, { invoiceType: "quotation", page: 1, limit: 10000 }, config);
                }
                const rentalQuotationCount = rentalQuotationRes.data?.entries?.length;

                // Fetch Rental Reports count (match rentalReportlist: reportType Rental_Report)
                const rentalReportQuery = new URLSearchParams({
                    reportType: 'Rental_Report',
                    page: '1',
                    limit: '1',
                }).toString();
                const rentalReportUrl =
                    auth?.user?.role === 3
                        ? `${import.meta.env.VITE_SERVER_URL}/api/v1/report/getByassigned/${auth?.user?._id}/Rental_Report?${rentalReportQuery}`
                        : `${import.meta.env.VITE_SERVER_URL}/api/v1/report/Rental_Report?${rentalReportQuery}`;
                const rentalReportRes = await axios.get(rentalReportUrl, config);
                const rentalReportCount =
                    rentalReportRes.data?.totalCount ?? rentalReportRes.data?.reports?.length ?? 0;

                const rentalGatePassQuery = new URLSearchParams({
                    reportType: 'Rental_Gate_Pass',
                    page: '1',
                    limit: '1',
                }).toString();
                const rentalGatePassUrl =
                    auth?.user?.role === 3
                        ? `${import.meta.env.VITE_SERVER_URL}/api/v1/report/getByassigned/${auth?.user?._id}/Rental_Gate_Pass?${rentalGatePassQuery}`
                        : `${import.meta.env.VITE_SERVER_URL}/api/v1/report/Rental_Gate_Pass?${rentalGatePassQuery}`;
                const rentalGatePassRes = await axios.get(rentalGatePassUrl, config);
                const rentalGatePassCount =
                    rentalGatePassRes.data?.totalCount ?? rentalGatePassRes.data?.reports?.length ?? 0;

                const [rentalDeliveryChallanCount, rentalReturnableChallanCount] = await Promise.all([
                    fetchDocCount('Rental_Delivery_Challan'),
                    fetchDocCount('Rental_Returnable_Challan'),
                ]);


                setRecordCounts(prevCounts => ({
                    ...prevCounts,
                    serviceEnquiries: serviceEnquiriesCount,
                    serviceProduct: serviceProductCount,
                    serviceInvoice: serviceInvoiceCount,
                    serviceQuotation: quotationInvoiceCount,
                    salesInvoice: salesInvoiceCount,
                    salesQuotation: salesQuotationCount,
                    serviceReport: serviceReportCount,
                    serviceGatePass: serviceGatePassCount,
                    serviceDeliveryChallan: serviceDeliveryChallanCount,
                    serviceReturnableChallan: serviceReturnableChallanCount,
                    rentalEnquiries: rentalEnquiriesCount,
                    rentalProduct: rentalProductCount,
                    rentalInvoice: rentalInvoiceCount,
                    rentalQuotation: rentalQuotationCount,
                    rentalReport: rentalReportCount,
                    rentalGatePass: rentalGatePassCount,
                    rentalDeliveryChallan: rentalDeliveryChallanCount,
                    rentalReturnableChallan: rentalReturnableChallanCount,
                    // serviceQuotation and rentalQuotation remain unchanged as APIs were not provided.
                }));

            } catch (error) {
                console.error("Error fetching record counts:", error);
                // Optionally, reset counts to 0 or handle the error state visually
                setRecordCounts(prevCounts => ({
                    ...prevCounts,
                    serviceEnquiries: 0,
                    serviceProduct: 0,
                    serviceInvoice: 0,
                    salesInvoice: 0,
                    salesQuotation: 0,
                    serviceReport: 0,
                    serviceGatePass: 0,
                    rentalEnquiries: 0,
                    rentalProduct: 0,
                    rentalInvoice: 0,
                    rentalReport: 0,
                    rentalGatePass: 0,
                }));
            }
        };

        fetchRecordCounts();
    }, [auth?.user, auth?.token]);

    // {{ edit_2 }}
    const hasPermission = (key) => {
        return userPermissions.some(p => p.key === key && p.actions.includes('view')) || auth?.user?.role === 1;
    };
    const isEmployee = Number(auth?.user?.role) === 3;
    const canViewCustomerEngagement = [
        'otherSettingsCompanyQr',
        'otherSettingsQrComplaints',
        'otherSettingsNoticeBoard',
        'otherSettingsCustomerNotices',
        'otherSettingsBirthday',
        'otherSettingsVideoService',
    ].some((key) => hasPermission(key));
    const canViewSalesInvoices = hasPermission('salesInvoice') || (isEmployee && hasPermission('salesOrders'));
    const canViewSalesQuotations = hasPermission('salesQuotation') || (isEmployee && hasPermission('salesOrders'));
    // {{ edit_2 }}

    // Function to toggle section expansion
    const toggleSection = (sectionName) => {
        setExpandedSections(prevState => ({
            ...prevState,
            [sectionName]: !prevState[sectionName]
        }));
    };

    return (
        <div className="flex flex-col gap-5 w-full">
            {/* User Info */}
            <div className="flex relative items-center gap-4 p-4 bg-gradient-to-r from-[#019ee3] to-[#afcb09] rounded-2xl shadow-lg">
                <img
                    src="https://static-assets-web.flixcart.com/fk-p-linchpin-web/fk-cp-zion/img/profile-pic-male_4811a1.svg"
                    alt="user svg"
                    className="w-14 h-14 rounded-full border-4 border-white shadow"
                />
                <div className="flex flex-col justify-center p-1 text-white">
                    <div className="text-xs opacity-80">Hello,</div>
                    <div className="font-bold text-base">{auth?.user?.name}</div>
                </div>
                <div
                    className="hover:scale-105 absolute right-4 top-2 cursor-pointer sm:hidden text-white"
                    onClick={toggleMenu}
                >
                    <GiCrossMark size={22} />
                </div>
            </div>

            {/* Menu Sections */}
            <div className="bg-white flex flex-col justify-center rounded-2xl shadow-lg overflow-y-auto">
                {/* Account Settings */}
                {/* {{ edit_3 }} */}
                {hasPermission('accountSettings') && (
                    <div className="flex flex-col justify-center border-b">
                        {/* Clickable Header */}
                        <button
                            className="flex flex-row items-center justify-between w-full gap-3 pl-4 pr-3 py-3 cursor-pointer hover:bg-gray-100 transition-colors"
                            onClick={() => toggleSection('account')}
                        >
                            <div className="flex items-center gap-3">
                                <PersonIcon className="text-[#019ee3]" />
                                <div className="font-semibold text-sm text-gray-600 tracking-wide">
                                    ACCOUNT SETTINGS
                                </div>
                            </div>
                            <KeyboardArrowDownIcon
                                className={`text-gray-600 transition-transform ${expandedSections.account ? 'rotate-180' : 'rotate-0'}`}
                            />
                        </button>
                        {/* Links conditionally rendered */}
                        {expandedSections.account && (
                            <div className="flex flex-col text-black font-light text-sm mb-2">
                                {hasPermission('accountSettings') && (
                                    <>

                                        <NavLink
                                            to="./profile"
                                            onClick={scrollToTop}
                                            className={({ isActive }) =>
                                                `rounded-lg mx-2 my-1 transition-all ${isActive
                                                    ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                    : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                }`
                                            }
                                        >
                                            <div className="h-10 px-8 flex items-center">
                                                Profile Information
                                            </div>
                                        </NavLink>
                                        <NavLink
                                            to="./activity-log/list"
                                            onClick={scrollToTop}
                                            className={({ isActive }) =>
                                                `rounded-lg mx-2 my-1 transition-all ${isActive
                                                    ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                    : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                }`
                                            }
                                        >
                                            <div className="h-10 px-8 flex items-center">
                                                My Petrol Forms
                                            </div>
                                        </NavLink>
                                    </>


                                )}
                                        <NavLink
                                            to="./address"
                                            onClick={scrollToTop}
                                            className={({ isActive }) =>
                                                `rounded-lg mx-2 my-1 transition-all ${isActive
                                                    ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                    : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                }`
                                            }
                                        >
                                            <div className="h-10 px-8 flex items-center">
                                                Manage Addresses
                                            </div>
                                        </NavLink>
                            </div>
                        )}
                    </div>
                )}
                {/* {{ edit_3 }} */}

                {/* Dashboard */}
                {/* {{ edit_4 }} */}
                {hasPermission('adminDashboard') && (
                    <div className="flex flex-col justify-center border-b">
                        {/* Clickable Header */}
                        <button
                            className="flex flex-row items-center justify-between w-full gap-3 pl-4 pr-3 py-3 cursor-pointer hover:bg-gray-100 transition-colors"
                            onClick={() => toggleSection('dashboard')}
                        >
                            <div className="flex items-center gap-3">
                                <BarChartIcon className="text-[#019ee3]" />
                                <div className="font-semibold text-sm text-gray-600 tracking-wide">
                                    ADMIN DASHBOARD
                                </div>
                            </div>
                            <KeyboardArrowDownIcon
                                className={`text-gray-600 transition-transform ${expandedSections.dashboard ? 'rotate-180' : 'rotate-0'}`}
                            />
                        </button>
                        {/* Links conditionally rendered */}
                        {expandedSections.dashboard && (
                            <div className="flex flex-col text-black font-light text-sm mb-2">
                                {/* Sales Section */}
                                {hasPermission('sales') && (
                                    <div className="flex flex-col justify-center">
                                        <button
                                            className="flex flex-row items-center justify-between w-full gap-3 pl-4 pr-3 py-3 cursor-pointer hover:bg-gray-100 transition-colors"
                                            onClick={() => toggleSection('sales')}
                                        >
                                            <div className="flex items-center gap-3">
                                                <ShoppingBagIcon className="text-[#019ee3]" />
                                                <div className="font-semibold text-sm text-gray-600 tracking-wide">
                                                    Sales
                                                </div>
                                            </div>
                                            <KeyboardArrowDownIcon
                                                className={`text-gray-600 transition-transform ${expandedSections.sales ? 'rotate-180' : 'rotate-0'}`}
                                            />
                                        </button>
                                        {expandedSections.sales && (
                                            <div className="flex flex-col text-black font-light text-sm mb-2">
                                                {hasPermission('salesAllProducts') && (
                                                    <NavLink
                                                        to="./all-products"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center">
                                                            Products
                                                        </div>
                                                    </NavLink>
                                                )}
                                                {/* Orders Link */}
                                                {hasPermission('salesOrders') && (
                                                    <NavLink
                                                        to="./orders"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center gap-3">
                                                            <ShoppingBagIcon sx={{ fontSize: "20px" }} />
                                                            Orders
                                                        </div>
                                                    </NavLink>
                                                )}
                                                {canViewSalesInvoices && (
                                                    <NavLink
                                                        to="./salesInvoiceList"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center">
                                                            Invoices <span className="ml-2 text-xs font-normal text-gray-500 bg-gray-200 px-2 py-1 rounded-full">{recordCounts?.salesInvoice}</span>
                                                        </div>
                                                    </NavLink>
                                                )}
                                                {canViewSalesQuotations && (
                                                    <NavLink
                                                        to="./salesQuotationList"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center">
                                                            Quotations <span className="ml-2 text-xs font-normal text-gray-500 bg-gray-200 px-2 py-1 rounded-full">{recordCounts?.salesQuotation}</span>
                                                        </div>
                                                    </NavLink>
                                                )}
                                                {hasPermission('salesAllCategory') && (
                                                    <NavLink
                                                        to="./all-category"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center">
                                                            All Category
                                                        </div>
                                                    </NavLink>
                                                )}

                                                {/* Commission Link (Direct) */}
                                                {hasPermission('salesCommission') && (
                                                    <NavLink
                                                        to="./commission?commissionFrom=Sales"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center gap-3">
                                                            <BarChartIcon sx={{ fontSize: "20px" }} /> {/* Reusing BarChartIcon for Partners */}
                                                            Partners
                                                        </div>
                                                    </NavLink>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Service Section */}
                                {hasPermission('service') && (
                                    <div className="flex flex-col justify-center">
                                        <button
                                            className="flex flex-row items-center justify-between w-full gap-3 pl-4 pr-3 py-3 cursor-pointer hover:bg-gray-100 transition-colors"
                                            onClick={() => toggleSection('service')}
                                        >
                                            <div className="flex items-center gap-3">
                                                <SupportAgentIcon className="text-[#019ee3]" />
                                                <div className="font-semibold text-sm text-gray-600 tracking-wide">
                                                    Service
                                                </div>
                                            </div>
                                            <KeyboardArrowDownIcon
                                                className={`text-gray-600 transition-transform ${expandedSections.service ? 'rotate-180' : 'rotate-0'}`}
                                            />
                                        </button>
                                        {expandedSections.service && (
                                            <div className="flex flex-col text-black font-light text-sm mb-2">
                                                {hasPermission('serviceEnquiries') && (
                                                    <NavLink
                                                        to="./service-enquiries"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center">
                                                            Enquiries <span className="ml-2 text-xs font-normal text-gray-500 bg-gray-200 px-2 py-1 rounded-full">{recordCounts?.serviceEnquiries}</span>
                                                        </div>
                                                    </NavLink>
                                                )}
                                                {/* All Products under Service */}
                                                {hasPermission('serviceProductList') && (
                                                    <NavLink
                                                        to="./serviceProductList"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center">
                                                            Products <span className="ml-2 text-xs font-normal text-gray-500 bg-gray-200 px-2 py-1 rounded-full">{recordCounts?.serviceProduct}</span>
                                                        </div>
                                                    </NavLink>
                                                )}
                                                {hasPermission('serviceInvoice') && (
                                                    <NavLink
                                                        to="./serviceInvoiceList"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center">
                                                            Invoices <span className="ml-2 text-xs font-normal text-gray-500 bg-gray-200 px-2 py-1 rounded-full">{recordCounts?.serviceInvoice}</span>
                                                        </div>
                                                    </NavLink>
                                                )}
                                                {hasPermission('serviceQuotation') && (
                                                    <NavLink
                                                        to="./ServiceQuotationList"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center">
                                                            Quotations <span className="ml-2 text-xs font-normal text-gray-500 bg-gray-200 px-2 py-1 rounded-full">{recordCounts?.serviceQuotation}</span>
                                                        </div>
                                                    </NavLink>
                                                )}
                                                {hasPermission('serviceReport') && (<NavLink
                                                    to="./serviceReportlist"
                                                    onClick={scrollToTop}
                                                    className={({ isActive }) =>
                                                        `rounded-lg mx-2 my-1 transition-all ${isActive
                                                            ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                            : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                        }`
                                                    }
                                                >
                                                    <div className="h-10 px-8 flex items-center">
                                                        Reports <span className="ml-2 text-xs font-normal text-gray-500 bg-gray-200 px-2 py-1 rounded-full">{recordCounts?.serviceReport}</span>
                                                    </div>
                                                </NavLink>)}
                {hasPermission('serviceGatePass') && (<NavLink
                                                    to="./serviceGatePassList"
                                                    onClick={scrollToTop}
                                                    className={({ isActive }) =>
                                                        `rounded-lg mx-2 my-1 transition-all ${isActive
                                                            ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                            : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                        }`
                                                    }
                                                >
                                                    <div className="h-10 px-8 flex items-center">
                                                        Gate Pass <span className="ml-2 text-xs font-normal text-gray-500 bg-gray-200 px-2 py-1 rounded-full">{recordCounts?.serviceGatePass}</span>
                                                    </div>
                                                </NavLink>)}
                {hasPermission('serviceDeliveryChallan') && (<NavLink
                                                    to="./serviceDeliveryChallanList"
                                                    onClick={scrollToTop}
                                                    className={({ isActive }) =>
                                                        `rounded-lg mx-2 my-1 transition-all ${isActive
                                                            ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                            : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                        }`
                                                    }
                                                >
                                                    <div className="h-10 px-8 flex items-center">
                                                        Delivery Challan (DC Copy) <span className="ml-2 text-xs font-normal text-gray-500 bg-gray-200 px-2 py-1 rounded-full">{recordCounts?.serviceDeliveryChallan}</span>
                                                    </div>
                                                </NavLink>)}
                {hasPermission('serviceReturnableChallan') && (<NavLink
                                                    to="./serviceReturnableChallanList"
                                                    onClick={scrollToTop}
                                                    className={({ isActive }) =>
                                                        `rounded-lg mx-2 my-1 transition-all ${isActive
                                                            ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                            : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                        }`
                                                    }
                                                >
                                                    <div className="h-10 px-8 flex items-center">
                                                        Returnable Challan <span className="ml-2 text-xs font-normal text-gray-500 bg-gray-200 px-2 py-1 rounded-full">{recordCounts?.serviceReturnableChallan}</span>
                                                    </div>
                                                </NavLink>)}
                                                {/* Commission under Service */}
                                                {hasPermission('servicePartner') && (
                                                    <NavLink
                                                        to="./commission?commissionFrom=Service"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center">
                                                            Partners
                                                        </div>
                                                    </NavLink>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Rental Section */}
                                {hasPermission('rental') && (
                                    <div className="flex flex-col justify-center">
                                        <button
                                            className="flex flex-row items-center justify-between w-full gap-3 pl-4 pr-3 py-3 cursor-pointer hover:bg-gray-100 transition-colors"
                                            onClick={() => toggleSection('rental')}
                                        >
                                            <div className="flex items-center gap-3">
                                                <HomeWorkIcon className="text-[#019ee3]" />
                                                <div className="font-semibold text-sm text-gray-600 tracking-wide">
                                                    Rental
                                                </div>
                                            </div>
                                            <KeyboardArrowDownIcon
                                                className={`text-gray-600 transition-transform ${expandedSections.rental ? 'rotate-180' : 'rotate-0'}`}
                                            />
                                        </button>
                                        {expandedSections.rental && (
                                            <div className="flex flex-col text-black font-light text-sm mb-2">
                                                {/* Commission under Rental */}
                                                {hasPermission('rentalEnquiries') && (
                                                    <NavLink
                                                        to="./rental-enquiries"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center">
                                                            Enquiries <span className="ml-2 text-xs font-normal text-gray-500 bg-gray-200 px-2 py-1 rounded-full">{recordCounts?.rentalEnquiries}</span>
                                                        </div>
                                                    </NavLink>
                                                )}
                                                {/* All Products under Rental */}
                                                {hasPermission('rentalAllProducts') && (
                                                    <NavLink
                                                        to="./rentalProductList"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center">
                                                            Products <span className="ml-2 text-xs font-normal text-gray-500 bg-gray-200 px-2 py-1 rounded-full">{recordCounts?.rentalProduct}</span>
                                                        </div>
                                                    </NavLink>
                                                )}
                                                {/* Invoice Link */}
                                                {hasPermission('rentalInvoice') && (
                                                    <NavLink
                                                        to="./rentalInvoiceList"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center gap-3">
                                                            Invoices <span className="ml-2 text-xs font-normal text-gray-500 bg-gray-200 px-2 py-1 rounded-full">{recordCounts?.rentalInvoice}</span>
                                                        </div>
                                                    </NavLink>
                                                )}
                                                {hasPermission('rentalQuotation') && (
                                                    <NavLink
                                                        to="./rentalQuotationList"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center gap-3">
                                                            Quotations <span className="ml-2 text-xs font-normal text-gray-500 bg-gray-200 px-2 py-1 rounded-full">{recordCounts?.rentalQuotation}</span>
                                                        </div>
                                                    </NavLink>
                                                )}
                                                {hasPermission('rentalPartners') && (
                                                    <NavLink
                                                        to="./commission?commissionFrom=Rental"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center">
                                                            Partners
                                                        </div>
                                                    </NavLink>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}
                                {/* Vendor Section */}
                                {hasPermission('vendor') && (
                                    <div className="flex flex-col justify-center">
                                        <button
                                            className="flex flex-row items-center justify-between w-full gap-3 pl-4 pr-3 py-3 cursor-pointer hover:bg-gray-100 transition-colors"
                                            onClick={() => toggleSection('vendor')}
                                        >
                                            <div className="flex items-center gap-3">
                                                <StoreIcon className="text-[#019ee3]" />
                                                <div className="font-semibold text-sm text-gray-600 tracking-wide">
                                                    Vendors
                                                </div>
                                            </div>
                                            <KeyboardArrowDownIcon
                                                className={`text-gray-600 transition-transform ${expandedSections.vendor ? 'rotate-180' : 'rotate-0'}`}
                                            />
                                        </button>
                                        {expandedSections.vendor && (
                                            <div className="flex flex-col text-black font-light text-sm mb-2">
                                                {hasPermission('vendorList') && (
                                                    <NavLink
                                                        to="./vendorList"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center">
                                                            Vendors List
                                                        </div>
                                                    </NavLink>
                                                )}
                                                {hasPermission('vendorProducts') && (
                                                    <NavLink
                                                        to="./vendorProductList"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center">
                                                            Vendor Products
                                                        </div>
                                                    </NavLink>
                                                )}
                                                {hasPermission('vendorPurchaseList') && (
                                                    <NavLink
                                                        to="./purchaseList"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center">
                                                            Material List
                                                        </div>
                                                    </NavLink>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {hasPermission('reports') && (
                                    <div className="flex flex-col justify-center">
                                        <button
                                            className="flex flex-row items-center justify-between w-full gap-3 pl-4 pr-3 py-3 cursor-pointer hover:bg-gray-100 transition-colors"
                                            onClick={() => toggleSection('reports')}
                                        >
                                            <div className="flex items-center gap-3">
                                                <AssessmentIcon className="text-[#019ee3]" />
                                                <div className="font-semibold text-sm text-gray-600 tracking-wide">
                                                    Reports
                                                </div>
                                            </div>
                                            <KeyboardArrowDownIcon
                                                className={`text-gray-600 transition-transform ${expandedSections.reports ? 'rotate-180' : 'rotate-0'}`}
                                            />
                                        </button>
                                        {expandedSections.reports && (
                                            <div className="flex flex-col text-black font-light text-sm mb-2">

                                                {hasPermission('reportsCompanyReport') && (
                                                    <NavLink
                                                        to="./companyReports"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center">
                                                            Over all Company Details
                                                        </div>
                                                    </NavLink>
                                                )}
                                                {hasPermission('reportsService') && (
                                                    <NavLink
                                                        to="./serviceReportsSummary"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center">
                                                            Service Over all Details
                                                        </div>
                                                    </NavLink>
                                                )}
                                                {hasPermission('reportsRental') && (<NavLink
                                                    to="./rentalReportsSummary"
                                                    onClick={scrollToTop}
                                                    className={({ isActive }) =>
                                                        `rounded-lg mx-2 my-1 transition-all ${isActive
                                                            ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                            : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                        }`
                                                    }
                                                >
                                                    <div className="h-10 px-8 flex items-center">
                                                        Rental Over all Details
                                                    </div>
                                                </NavLink>)}
                                                {hasPermission('reportsSales') && (
                                                    <NavLink
                                                        to="./salesReportsSummary"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center">
                                                            Sales Over all Details
                                                        </div>
                                                    </NavLink>
                                                )}
                                                {hasPermission('reportsEmployeeList') && (
                                                    <NavLink
                                                        to="./employee"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center">
                                                            Employees
                                                        </div>
                                                    </NavLink>
                                                )}
                                                {hasPermission('reportsUserList') && (
                                                    <NavLink
                                                        to="./Users"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center">
                                                            Customers & Partners
                                                        </div>
                                                    </NavLink>
                                                )}

                                                {hasPermission('reportsActivityLog') && (
                                                    <NavLink
                                                        to="./activityLogReport"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center gap-3">
                                                            <AssessmentIcon sx={{ fontSize: "20px" }} />
                                                            Petrol Form
                                                        </div>
                                                    </NavLink>
                                                )}
                                                {hasPermission('reportsLeaveReport') && (
                                                    <NavLink
                                                        to="./leaveReport"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center gap-3">
                                                            <AssessmentIcon sx={{ fontSize: "20px" }} />
                                                            Leave Report
                                                        </div>
                                                    </NavLink>
                                                )}
                                                {hasPermission('reportsEmployeeBenefits') && (
                                                    <NavLink
                                                        to="./employeeBenefitsReport"
                                                        onClick={scrollToTop}
                                                        className={({ isActive }) =>
                                                            `rounded-lg mx-2 my-1 transition-all ${isActive
                                                                ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                                : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                            }`
                                                        }
                                                    >
                                                        <div className="h-10 px-8 flex items-center gap-3">
                                                            <AssessmentIcon sx={{ fontSize: "20px" }} />
                                                            Employee Benefits
                                                        </div>
                                                    </NavLink>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}
                                {/* Removed Users and Employee links as they are not in the new structure */}
                            </div>
                        )}
                    </div>
                )}
                {/* {{ edit_4 }} */}

                {(auth?.user?.role === 1 || hasPermission('requests')) && (
                    <div className="flex flex-col justify-center border-b">
                        <NavLink
                            to="./requests"
                            onClick={scrollToTop}
                            className={({ isActive }) =>
                                `flex flex-row items-center gap-3 pl-4 pr-3 py-3 cursor-pointer transition-colors ${
                                    isActive ? "bg-[#e6fbff]" : "hover:bg-gray-100"
                                }`
                            }
                        >
                            <InboxIcon className="text-[#019ee3]" />
                            <div className="font-semibold text-sm text-gray-600 tracking-wide">
                                REQUESTS
                            </div>
                        </NavLink>
                    </div>
                )}

                {canViewCustomerEngagement && (
                    <div className="flex flex-col justify-center border-b">
                        <button
                            className="flex flex-row items-center justify-between w-full gap-3 pl-4 pr-3 py-3 cursor-pointer hover:bg-gray-100 transition-colors"
                            onClick={() => toggleSection('engagement')}
                        >
                            <div className="flex items-center gap-3">
                                <InboxIcon className="text-[#019ee3]" />
                                <div className="font-semibold text-sm text-gray-600 tracking-wide">
                                    CUSTOMER ENGAGEMENT
                                </div>
                            </div>
                            <KeyboardArrowDownIcon
                                className={`text-gray-600 transition-transform ${expandedSections.engagement ? 'rotate-180' : 'rotate-0'}`}
                            />
                        </button>
                        {expandedSections.engagement && (
                            <div className="flex flex-col text-black font-light text-sm mb-2">
                                {hasPermission('otherSettingsCompanyQr') && (
                                    <NavLink to="./company-qr" onClick={scrollToTop} className={({ isActive }) => `rounded-lg mx-2 my-1 transition-all ${isActive ? "font-semibold text-[#019ee3] bg-[#e6fbff]" : "hover:bg-[#e6fbff] hover:text-[#019ee3]"}`}>
                                        <div className="h-10 px-8 flex items-center">Company QR</div>
                                    </NavLink>
                                )}
                                {hasPermission('otherSettingsQrComplaints') && (
                                    <NavLink to="./qr-complaints" onClick={scrollToTop} className={({ isActive }) => `rounded-lg mx-2 my-1 transition-all ${isActive ? "font-semibold text-[#019ee3] bg-[#e6fbff]" : "hover:bg-[#e6fbff] hover:text-[#019ee3]"}`}>
                                        <div className="h-10 px-8 flex items-center">QR Complaints</div>
                                    </NavLink>
                                )}
                                {hasPermission('otherSettingsNoticeBoard') && (
                                    <NavLink to="./notice-board" onClick={scrollToTop} className={({ isActive }) => `rounded-lg mx-2 my-1 transition-all ${isActive ? "font-semibold text-[#019ee3] bg-[#e6fbff]" : "hover:bg-[#e6fbff] hover:text-[#019ee3]"}`}>
                                        <div className="h-10 px-8 flex items-center">Notice Board</div>
                                    </NavLink>
                                )}
                                {hasPermission('otherSettingsCustomerNotices') && (
                                    <NavLink to="./customer-notices" onClick={scrollToTop} className={({ isActive }) => `rounded-lg mx-2 my-1 transition-all ${isActive ? "font-semibold text-[#019ee3] bg-[#e6fbff]" : "hover:bg-[#e6fbff] hover:text-[#019ee3]"}`}>
                                        <div className="h-10 px-8 flex items-center">Customer Notices</div>
                                    </NavLink>
                                )}
                                {hasPermission('otherSettingsBirthday') && (
                                    <NavLink to="./birthday-messages" onClick={scrollToTop} className={({ isActive }) => `rounded-lg mx-2 my-1 transition-all ${isActive ? "font-semibold text-[#019ee3] bg-[#e6fbff]" : "hover:bg-[#e6fbff] hover:text-[#019ee3]"}`}>
                                        <div className="h-10 px-8 flex items-center">Birthday Messages</div>
                                    </NavLink>
                                )}
                                {hasPermission('otherSettingsVideoService') && (
                                    <NavLink to="./video-service" onClick={scrollToTop} className={({ isActive }) => `rounded-lg mx-2 my-1 transition-all ${isActive ? "font-semibold text-[#019ee3] bg-[#e6fbff]" : "hover:bg-[#e6fbff] hover:text-[#019ee3]"}`}>
                                        <div className="h-10 px-8 flex items-center">Video Service</div>
                                    </NavLink>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {/* {{ edit_5 }} */}
                {hasPermission('otherSettings') && (
                    <div className="flex flex-col justify-center border-b">
                        <button
                            className="flex flex-row items-center justify-between w-full gap-3 pl-4 pr-3 py-3 cursor-pointer hover:bg-gray-100 transition-colors"
                            onClick={() => toggleSection('otherSettings')}
                        >
                            <div className="flex items-center gap-3">
                                <SettingsIcon className="text-[#019ee3]" />
                                <div className="font-semibold text-sm text-gray-600 tracking-wide">
                                    OTHER SETTINGS
                                </div>
                            </div>
                            <KeyboardArrowDownIcon
                                className={`text-gray-600 transition-transform ${expandedSections.otherSettings ? 'rotate-180' : 'rotate-0'}`}
                            />
                        </button>
                        {expandedSections.otherSettings && (
                            <div className="flex flex-col text-black font-light text-sm mb-2">
                                {hasPermission('otherSettingsGst') && (
                                    <>
                                        {hasPermission('otherSettingsAllCompany') && (<NavLink
                                            to="./companyList"
                                            onClick={scrollToTop}
                                            className={({ isActive }) =>
                                                `rounded-lg mx-2 my-1 transition-all ${isActive
                                                    ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                    : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                }`
                                            }
                                        >
                                            <div className="h-10 px-8 flex items-center">
                                                Company
                                            </div>
                                        </NavLink>)}
                                        {hasPermission('otherSettingsGst') && (<NavLink
                                            to="./gst"
                                            onClick={scrollToTop}
                                            className={({ isActive }) =>
                                                `rounded-lg mx-2 my-1 transition-all ${isActive
                                                    ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                    : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                }`
                                            }
                                        >
                                            <div className="h-10 px-8 flex items-center">
                                                GST
                                            </div>
                                        </NavLink>)}
                                        {hasPermission('otherSettingsMenuSetting') && (<NavLink
                                            to="./menuSetting"
                                            onClick={scrollToTop}
                                            className={({ isActive }) =>
                                                `rounded-lg mx-2 my-1 transition-all ${isActive
                                                    ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                    : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                }`
                                            }
                                        >
                                            <div className="h-10 px-8 flex items-center">
                                                Menu setting
                                            </div>
                                        </NavLink>)}
                                        {hasPermission('otherSettingsSettings') && (<NavLink
                                            to="./settings"
                                            onClick={scrollToTop}
                                            className={({ isActive }) =>
                                                `rounded-lg mx-2 my-1 transition-all ${isActive
                                                    ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                    : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                }`
                                            }
                                        >
                                            <div className="h-10 px-8 flex items-center">
                                                FY Invoice Change
                                            </div>
                                        </NavLink>)}
                                        {hasPermission('otherSettingsFrontHome') && (<NavLink
                                            to="./front-home-settings"
                                            onClick={scrollToTop}
                                            className={({ isActive }) =>
                                                `rounded-lg mx-2 my-1 transition-all ${isActive
                                                    ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                    : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                }`
                                            }
                                        >
                                            <div className="h-10 px-8 flex items-center">
                                                Front Home Settings
                                            </div>
                                        </NavLink>)}
                                        {hasPermission('otherSettingsPayslip') && (
                                            <NavLink
                                                to="./payslip"
                                                onClick={scrollToTop}
                                                className={({ isActive }) =>
                                                    `rounded-lg mx-2 my-1 transition-all ${isActive
                                                        ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                        : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                    }`
                                                }
                                            >
                                                <div className="h-10 px-8 flex items-center">
                                                    Payslip
                                                </div>
                                            </NavLink>
                                        )}
                                        {hasPermission('salesAllCategory') && (
                                            <NavLink
                                                to="./all-category"
                                                onClick={scrollToTop}
                                                className={({ isActive }) =>
                                                    `rounded-lg mx-2 my-1 transition-all ${isActive
                                                        ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                        : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                    }`
                                                }
                                            >
                                                <div className="h-10 px-8 flex items-center">
                                                    Category
                                                </div>
                                            </NavLink>
                                        )}
                                        {hasPermission('otherSettingsCredit') && (<NavLink
                                            to="./credit"
                                            onClick={scrollToTop}
                                            className={({ isActive }) =>
                                                `rounded-lg mx-2 my-1 transition-all ${isActive
                                                    ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                    : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                }`
                                            }
                                        >
                                            <div className="h-10 px-8 flex items-center">
                                                Credit
                                                {/* {smsCredits != null && (
                                                    <span className="ml-2 text-xs font-normal text-gray-500 bg-gray-200 px-2 py-1 rounded-full">
                                                        SMS {Number(smsCredits).toLocaleString('en-IN')}
                                                    </span>
                                                )} */}
                                            </div>
                                        </NavLink>)}
                                        {hasPermission('otherSettingsGift') && (<NavLink
                                            to="./gift"
                                            onClick={scrollToTop}
                                            className={({ isActive }) =>
                                                `rounded-lg mx-2 my-1 transition-all ${isActive
                                                    ? "font-semibold text-[#019ee3] bg-[#e6fbff]"
                                                    : "hover:bg-[#e6fbff] hover:text-[#019ee3]"
                                                }`
                                            }
                                        >
                                            <div className="h-10 px-8 flex items-center">
                                                Gift
                                            </div>
                                        </NavLink>)}
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>

            <div className="flex flex-col justify-center border-b">
                <div className="flex flex-row items-center gap-3 pl-4 py-3 group">
                    <PowerSettingsNewIcon className="text-[#019ee3]" />
                    <button
                        className="font-semibold text-sm w-full h-10 flex items-center text-gray-600 group-hover:text-[#019ee3] transition"
                        onClick={handleLogout}
                    >
                        Logout
                    </button>
                </div>
            </div>

            <div className="flex flex-col items-start gap-2 p-4 bg-[#f7fafd] rounded-2xl shadow mt-3">
                <span className="text-xs font-medium text-gray-600">
                    Frequently Visited:
                </span>
                <div className="flex gap-3 text-xs text-[#019ee3] font-semibold">
                    <Link to="/forgot-password" className="hover:underline">Change Password</Link>
                    <Link to="/admin/orders" className="hover:underline">Track Order</Link>
                    <Link to="/" className="hover:underline">Help Center</Link>
                </div>
            </div>
        </div>
    );
};

export default AdminMenu;
