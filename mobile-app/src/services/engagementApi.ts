import axios from 'axios';
import * as DocumentPicker from 'expo-document-picker';
import { getApiBaseUrl } from './api';

const engagementBase = () => `${getApiBaseUrl()}/engagement`;

const tokenHeaders = (token?: string) => (token ? { headers: { Authorization: token } } : {});

export const engagementApi = {
  publicSettings: () => axios.get(`${engagementBase()}/public/settings`),
  qrCompanies: (search = '', token?: string) => axios.get(`${engagementBase()}/public/qr/companies`, { params: { search }, ...tokenHeaders(token) }),
  qrCompany: (companyId: string) => axios.get(`${engagementBase()}/public/qr/company/${companyId}`),
  qrLookup: (params: Record<string, string>) => axios.get(`${engagementBase()}/public/qr/lookup`, { params }),
  createQrComplaint: (payload: any) => axios.post(`${engagementBase()}/public/qr/complaints`, payload),
  customerQrComplaints: (params: Record<string, string>, token?: string) => axios.get(`${engagementBase()}/public/qr/complaints`, { params, ...tokenHeaders(token) }),
  editQrComplaint: (id: string, payload: any, token?: string) => axios.put(`${engagementBase()}/public/qr/complaints/${id}`, payload, tokenHeaders(token)),
  noticeBoard: (params?: Record<string, string>) => axios.get(`${engagementBase()}/public/notice-board`, { params }),
  videoSettings: () => axios.get(`${engagementBase()}/public/video/settings`),
  createVideoCase: (payload: any, token?: string) => axios.post(`${engagementBase()}/public/video/cases`, payload, tokenHeaders(token)),
  videoCasesByMobile: (mobile: string, token?: string) => axios.get(`${engagementBase()}/public/video/cases/${mobile}`, tokenHeaders(token)),
  videoCasesByCompany: (companyId: string, token?: string) => axios.get(`${engagementBase()}/public/video/company/${companyId}`, tokenHeaders(token)),
  editVideoCase: (id: string, payload: any, token?: string) => axios.put(`${engagementBase()}/public/video/cases/${id}`, payload, tokenHeaders(token)),
  payVideoCase: (id: string, payload: any) => axios.post(`${engagementBase()}/public/video/cases/${id}/pay`, payload),
  confirmVideoPayment: (orderId: string) => axios.get(`${engagementBase()}/public/video/pay/confirm`, { params: { order_id: orderId } }),
  checkBirthdayCoupon: (couponCode: string) => axios.get(`${engagementBase()}/public/birthday/coupon`, { params: { couponCode } }),
  redeemBirthdayCoupon: (payload: any) => axios.post(`${engagementBase()}/public/birthday/coupon/redeem`, payload),
  adminSettings: (token: string) => axios.get(`${engagementBase()}/settings`, { headers: { Authorization: token } }),
  saveSettings: (token: string, payload: any) => axios.put(`${engagementBase()}/settings`, payload, { headers: { Authorization: token } }),
  qrComplaints: (token: string, params?: any) => axios.get(`${engagementBase()}/qr/complaints`, { headers: { Authorization: token }, params }),
  updateQrComplaint: (token: string, id: string, payload: any) => axios.put(`${engagementBase()}/qr/complaints/${id}`, payload, { headers: { Authorization: token } }),
  sendQrComplaint: (token: string, id: string, payload: any) => axios.post(`${engagementBase()}/qr/complaints/${id}/send`, payload, { headers: { Authorization: token } }),
  noticePosts: (token: string) => axios.get(`${engagementBase()}/notice-posts`, { headers: { Authorization: token } }),
  createNoticePost: (token: string, payload: any) => axios.post(`${engagementBase()}/notice-posts`, payload, { headers: { Authorization: token } }),
  updateNoticePost: (token: string, id: string, payload: any) => axios.put(`${engagementBase()}/notice-posts/${id}`, payload, { headers: { Authorization: token } }),
  deleteNoticePost: (token: string, id: string) => axios.delete(`${engagementBase()}/notice-posts/${id}`, { headers: { Authorization: token } }),
  customerNotices: (token: string) => axios.get(`${engagementBase()}/customer-notices`, { headers: { Authorization: token } }),
  createCustomerNotice: (token: string, payload: any) => axios.post(`${engagementBase()}/customer-notices`, payload, { headers: { Authorization: token } }),
  updateCustomerNotice: (token: string, id: string, payload: any) => axios.put(`${engagementBase()}/customer-notices/${id}`, payload, { headers: { Authorization: token } }),
  sendCustomerNotice: (token: string, id: string, payload: any) => axios.post(`${engagementBase()}/customer-notices/${id}/send`, payload, { headers: { Authorization: token } }),
  birthdays: (token: string) => axios.get(`${engagementBase()}/birthdays`, { headers: { Authorization: token } }),
  sendBirthday: (token: string, payload: any) => axios.post(`${engagementBase()}/birthdays/send`, payload, { headers: { Authorization: token } }),
  redeemAdminCoupon: (token: string, payload: any) => axios.post(`${engagementBase()}/birthdays/coupon/redeem`, payload, { headers: { Authorization: token } }),
  videoCases: (token: string, params?: any) => axios.get(`${engagementBase()}/video/cases`, { headers: { Authorization: token }, params }),
  updateVideoCase: (token: string, id: string, payload: any) => axios.put(`${engagementBase()}/video/cases/${id}`, payload, { headers: { Authorization: token } }),
  companies: (token: string) => axios.get(`${getApiBaseUrl()}/company/all?page=1&limit=10000`, { headers: { Authorization: token } }),
};

export const pickAndUploadEngagementFile = async (token?: string) => {
  const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
  if (result.canceled || !result.assets?.[0]) return '';
  const asset = result.assets[0];
  const formData = new FormData();
  formData.append('file', {
    uri: asset.uri,
    name: `${Date.now()}-${asset.name || 'upload'}`,
    type: asset.mimeType || 'application/octet-stream',
  } as any);
  const headers: Record<string, string> = { 'Content-Type': 'multipart/form-data' };
  if (token) headers.Authorization = token;
  const res = await axios.post(`${getApiBaseUrl()}/auth/upload-file`, formData, { headers });
  return res?.data?.fileUrl || '';
};
