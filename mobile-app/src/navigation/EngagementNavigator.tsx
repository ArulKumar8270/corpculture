import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import QrEntryScreen from '../screens/Sales/QrEntryScreen';
import QrComplaintScreen from '../screens/Engagement/QrComplaintScreen';
import QrComplaintEditScreen from '../screens/Engagement/QrComplaintEditScreen';
import NoticeBoardScreen from '../screens/Engagement/NoticeBoardScreen';
import VideoServiceScreen from '../screens/Engagement/VideoServiceScreen';
import BirthdayCouponScreen from '../screens/Engagement/BirthdayCouponScreen';
import EngagementHubScreen from '../screens/Engagement/EngagementHubScreen';
import CompanyQrCodesScreen from '../screens/Engagement/CompanyQrCodesScreen';
import QrComplaintsAdminScreen from '../screens/Engagement/QrComplaintsAdminScreen';
import NoticeBoardAdminScreen from '../screens/Engagement/NoticeBoardAdminScreen';
import CustomerNoticeAdminScreen from '../screens/Engagement/CustomerNoticeAdminScreen';
import BirthdayAdminScreen from '../screens/Engagement/BirthdayAdminScreen';
import VideoServiceAdminScreen from '../screens/Engagement/VideoServiceAdminScreen';

const Stack = createStackNavigator();

export const PublicEngagementScreens = () => (
  <>
    <Stack.Screen name="QrEntry" component={QrEntryScreen} options={{ title: 'Corpculture QR' }} />
    <Stack.Screen name="QrComplaint" component={QrComplaintScreen} options={{ title: 'QR Complaint' }} />
    <Stack.Screen name="QrComplaintEdit" component={QrComplaintEditScreen} options={{ title: 'Edit Complaint' }} />
    <Stack.Screen name="NoticeBoard" component={NoticeBoardScreen} options={{ title: 'Notice Board' }} />
    <Stack.Screen name="VideoService" component={VideoServiceScreen} options={{ title: 'Video Service' }} />
    <Stack.Screen name="BirthdayCoupon" component={BirthdayCouponScreen} options={{ title: 'Birthday Coupon' }} />
  </>
);

export const AdminEngagementStack = () => (
  <Stack.Navigator>
    <Stack.Screen name="EngagementHub" component={EngagementHubScreen} options={{ title: 'Customer Engagement' }} />
    <Stack.Screen name="CompanyQrCodes" component={CompanyQrCodesScreen} options={{ title: 'Company QR' }} />
    <Stack.Screen name="QrComplaintsAdmin" component={QrComplaintsAdminScreen} options={{ title: 'QR Complaints' }} />
    <Stack.Screen name="NoticeBoardAdmin" component={NoticeBoardAdminScreen} options={{ title: 'Notice Board' }} />
    <Stack.Screen name="CustomerNoticeAdmin" component={CustomerNoticeAdminScreen} options={{ title: 'Customer Notices' }} />
    <Stack.Screen name="BirthdayAdmin" component={BirthdayAdminScreen} options={{ title: 'Birthday Messages' }} />
    <Stack.Screen name="VideoServiceAdmin" component={VideoServiceAdminScreen} options={{ title: 'Video Service' }} />
    <Stack.Screen name="QrEntry" component={QrEntryScreen} options={{ title: 'Customer QR' }} />
    <Stack.Screen name="QrComplaint" component={QrComplaintScreen} options={{ title: 'QR Complaint' }} />
    <Stack.Screen name="QrComplaintEdit" component={QrComplaintEditScreen} options={{ title: 'Edit Complaint' }} />
    <Stack.Screen name="NoticeBoard" component={NoticeBoardScreen} options={{ title: 'Notice Board' }} />
    <Stack.Screen name="VideoService" component={VideoServiceScreen} options={{ title: 'Video Service' }} />
    <Stack.Screen name="BirthdayCoupon" component={BirthdayCouponScreen} options={{ title: 'Birthday Coupon' }} />
  </Stack.Navigator>
);
