import React from 'react';
import { Text, TouchableOpacity, ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { usePermissions } from '../../hooks/usePermissions';
import { engagementStyles as styles } from './engagementStyles';
import EngagementHeader from './EngagementHeader';

const items = [
  { title: 'Company QR', text: 'Generate and open company complaint QR codes', screen: 'CompanyQrCodes', permission: 'otherSettingsCompanyQr' },
  { title: 'QR Complaints', text: 'Excel sheets, filters, edit, and Mode of Service send', screen: 'QrComplaintsAdmin', permission: 'otherSettingsQrComplaints' },
  { title: 'Notice Board', text: 'Groups, banners, and visible posts', screen: 'NoticeBoardAdmin', permission: 'otherSettingsNoticeBoard' },
  { title: 'Customer Notices', text: 'Add and reminder templates with send options', screen: 'CustomerNoticeAdmin', permission: 'otherSettingsCustomerNotices' },
  { title: 'Birthday Messages', text: 'P1–P5 wishes, coupons, and send list', screen: 'BirthdayAdmin', permission: 'otherSettingsBirthday' },
  { title: 'Video Service', text: 'Upload settings, charges, and engineer cases', screen: 'VideoServiceAdmin', permission: 'otherSettingsVideoService' },
  { title: 'Customer QR Entry', text: 'Open the customer-facing service hub', screen: 'QrEntry', permission: '' },
];

const EngagementHubScreen = () => {
  const navigation = useNavigation<any>();
  const { hasPermission } = usePermissions();
  return (
    <ScrollView style={styles.wrap}>
      <EngagementHeader title="Customer Engagement" subtitle="QR complaint, video, notice board, reminders, and birthday messages." />
      {items.filter((item) => !item.permission || hasPermission(item.permission, 'view')).map((item) => (
        <TouchableOpacity key={item.screen} style={styles.actionCard} onPress={() => navigation.navigate(item.screen)}>
          <Text style={styles.actionTitle}>{item.title}</Text>
          <Text style={styles.actionText}>{item.text}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
};

export default EngagementHubScreen;
