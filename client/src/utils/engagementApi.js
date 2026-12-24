import axios from "axios";

const API = () => `${import.meta.env.VITE_SERVER_URL}/api/v1/engagement`;

const tokenHeaders = (token) => (token ? { headers: { Authorization: token } } : {});

export const engagementApi = {
    publicSettings: () => axios.get(`${API()}/public/settings`),
    qrCompanies: (search = "", token) => axios.get(`${API()}/public/qr/companies`, { params: { search }, ...tokenHeaders(token) }),
    qrCompany: (companyId) => axios.get(`${API()}/public/qr/company/${companyId}`),
    qrLookup: (params) => axios.get(`${API()}/public/qr/lookup`, { params }),
    createQrComplaint: (payload) => axios.post(`${API()}/public/qr/complaints`, payload),
    customerQrComplaints: (params, token) => axios.get(`${API()}/public/qr/complaints`, { params, ...tokenHeaders(token) }),
    editQrComplaint: (id, payload, token) => axios.put(`${API()}/public/qr/complaints/${id}`, payload, tokenHeaders(token)),
    noticeBoard: (params) => axios.get(`${API()}/public/notice-board`, { params }),
    videoSettings: () => axios.get(`${API()}/public/video/settings`),
    createVideoCase: (payload, token) => axios.post(`${API()}/public/video/cases`, payload, tokenHeaders(token)),
    videoCasesByMobile: (mobile, token) => axios.get(`${API()}/public/video/cases/${mobile}`, tokenHeaders(token)),
    videoCasesByCompany: (companyId, token) => axios.get(`${API()}/public/video/company/${companyId}`, tokenHeaders(token)),
    editVideoCase: (id, payload, token) => axios.put(`${API()}/public/video/cases/${id}`, payload, tokenHeaders(token)),
    payVideoCase: (id, payload) => axios.post(`${API()}/public/video/cases/${id}/pay`, payload),
    confirmVideoPayment: (orderId) => axios.get(`${API()}/public/video/pay/confirm`, { params: { order_id: orderId } }),
    checkBirthdayCoupon: (couponCode) => axios.get(`${API()}/public/birthday/coupon`, { params: { couponCode } }),
    redeemBirthdayCoupon: (payload) => axios.post(`${API()}/public/birthday/coupon/redeem`, payload),
};

export const uploadEngagementFile = async (file, token) => {
    const renamed = new File([file], `${Date.now()}-${file.name}`, { type: file.type });
    const formData = new FormData();
    formData.append("file", renamed);
    const headers = token ? { Authorization: token } : {};
    const res = await axios.post(`${import.meta.env.VITE_SERVER_URL}/api/v1/auth/upload-file`, formData, { headers });
    return res?.data?.fileUrl || "";
};

export const authHeaders = (token) => ({ headers: { Authorization: token } });
