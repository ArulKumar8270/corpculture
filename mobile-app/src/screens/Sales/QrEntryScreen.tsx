import React from 'react';
import { ScrollView, Text, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import EngagementHeader from '../Engagement/EngagementHeader';
import { engagementStyles as styles } from '../Engagement/engagementStyles';

const actions = [
  { title: 'Create Complaint', text: 'New, existing, or one-time customer complaint', screen: 'QrComplaint' },
  { title: 'Edit Complaint', text: 'Update a complaint with the logged mobile number', screen: 'QrComplaintEdit' },
  { title: 'Video Service', text: 'Upload a product video and complete payment', screen: 'VideoService' },
  { title: 'Notice Board', text: 'Sales and service notices for your company', screen: 'NoticeBoard' },
  { title: 'Birthday Coupon', text: 'Check or redeem a birthday coupon', screen: 'BirthdayCoupon' },
];

const QrEntryScreen = () => {
  const navigation = useNavigation<any>();
  return (
    <ScrollView style={styles.wrap}>
      <EngagementHeader title="Corpculture QR" subtitle="Scan a company QR or choose a service below." />
      {actions.map((item) => (
        <TouchableOpacity key={item.screen} style={styles.actionCard} onPress={() => navigation.navigate(item.screen)}>
          <Text style={styles.actionTitle}>{item.title}</Text>
          <Text style={styles.actionText}>{item.text}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
};

export default QrEntryScreen;
