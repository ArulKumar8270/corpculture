import { Routes, Route } from "react-router-dom";
import Home from "../pages/Home/Home";
import PageNotFound from "./../pages/PageNotFound";
import Login from "../pages/Auth/Login";
import Register from "../pages/Auth/Register";
import ForgotPassword from "../pages/Auth/ForgotPassword";
import Dashboard from "../pages/user/Dashboard";
import AdminDashboard from "../pages/Admin/AdminDashboard";
import PrivateRoute from "./PrivateRoute";
import AdminRoute from "./AdminRoute";
import Products from "../pages/Products/Products";
import ProductPage from "../components/ProductListing/ProductPage.jsx";
import Orders from "./../pages/user/Orders/Orders";
import Wishlist from "../pages/user/Wishlist/Wishlist";
import Cart from "../pages/user/Cart/Cart";
import Shipping from "../pages/user/Cart/Shipping";
import OrderSuccess from "../pages/user/Cart/OrderSuccess";
import OrderFailed from "../pages/user/Cart/OrderFailed";
import PaymentReturn from "../pages/user/Cart/PaymentReturn";
import OrderDetails from "../pages/user/Orders/OrderDetails";
import AdminOrders from "../pages/Admin/AdminOrders";
import AdminCommission from "../pages/Admin/AdminCommission";
import AdminEmployees from "../pages/Admin/adminemployees";
import AddEmployee from "../pages/Admin/addemployee";
import Users from "../pages/Admin/Users";
import EmployeeDetails from "../pages/Admin/EmployeeDetails";
import UpdateOrders from "../pages/Admin/UpdateOrders";
import DeleteAllOrder from "../pages/DeleteAllOrder.jsx";
import CreditManagement from "../pages/Admin/CreditManagement";
import QrEntryPage from "../pages/Public/QrEntryPage";
import QrDemoPage from "../pages/Public/QrDemoPage";
import QrComplaintPage from "../pages/Public/QrComplaintPage";
import NoticeBoardPage from "../pages/Public/NoticeBoardPage";
import VideoServicePage from "../pages/Public/VideoServicePage";
import VideoPaymentReturn from "../pages/Public/VideoPaymentReturn";
import QrComplaintEditPage from "../pages/Public/QrComplaintEditPage";
import BirthdayCouponPage from "../pages/Public/BirthdayCouponPage";
import TermsAndConditions from "../pages/Legal/TermsAndConditions";
import RefundAndReturnPolicy from "../pages/Legal/RefundAndReturnPolicy";
import PrivacyPolicy from "../pages/Legal/PrivacyPolicy";

const Routers = () => {
    return (
        <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/products" element={<Products />} />
            <Route path="/search" element={<Products />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/qr" element={<QrEntryPage />} />
            <Route path="/qr/complaint" element={<QrComplaintPage />} />
            <Route path="/qr/edit" element={<QrComplaintEditPage />} />
            <Route path="/qr/:companyId" element={<QrComplaintPage />} />
            <Route path="/qr-demo" element={<QrDemoPage />} />
            <Route path="/notice-board" element={<NoticeBoardPage />} />
            <Route path="/video-service" element={<VideoServicePage />} />
            <Route path="/video-payment-return" element={<VideoPaymentReturn />} />
            <Route path="/birthday-coupon" element={<BirthdayCouponPage />} />
            <Route path="/terms-and-conditions" element={<TermsAndConditions />} />
            <Route path="/refund-and-return-policy" element={<RefundAndReturnPolicy />} />
            <Route path="/privacy-policy" element={<PrivacyPolicy />} />
            <Route path="/shipping/payment-return" element={<PaymentReturn />} />
            <Route path="/shipping" element={<PrivateRoute />}>
                <Route path="" element={<Shipping />} />
                <Route path="payment-return" element={<PaymentReturn />} />
                <Route path="confirm" element={<OrderSuccess />} />
                <Route path="failed" element={<OrderFailed />} />
            </Route>
            <Route path="product/:productId" element={<ProductPage />} />
            <Route path="/user" element={<PrivateRoute />}>
                <Route path="dashboard/*" element={<Dashboard />} />
                <Route path="orders" element={<Orders />} />
                <Route
                    path="orders/order_details/:id"
                    element={<OrderDetails />}
                />
                <Route path="wishlist" element={<Wishlist />} />
            </Route>
            <Route path="/admin" element={<AdminRoute />}>
                <Route path="dashboard/*" element={<AdminDashboard />} />
                <Route path="orders" element={<AdminOrders />} />
                <Route path="commission" element={<AdminCommission />} />
                <Route path="AdminEmployees" element={<AdminEmployees />} />
                <Route path="AddEmployee" element={<AddEmployee />} />
                <Route path="users" element={<Users />} />
                <Route path="employee_details/:id" element={<EmployeeDetails />} />
                <Route
                    path="orders/order_details/:id"
                    element={<UpdateOrders />}
                />
                <Route path="credit" element={<CreditManagement />} />
            </Route>
            <Route path="*" element={<PageNotFound />} />
            <Route path="/all-order/delete" element={<DeleteAllOrder />} />
        </Routes>
    );
};

export default Routers;
