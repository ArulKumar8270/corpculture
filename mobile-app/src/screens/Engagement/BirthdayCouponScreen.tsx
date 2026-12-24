import React, { useState } from 'react';
import { Text, TextInput, TouchableOpacity, View, ScrollView } from 'react-native';
import Toast from 'react-native-toast-message';
import { engagementApi } from '../../services/engagementApi';
import { engagementStyles as styles } from './engagementStyles';
import EngagementHeader from './EngagementHeader';

const BirthdayCouponScreen = () => {
  const [couponCode, setCouponCode] = useState('');
  const [coupon, setCoupon] = useState<any>(null);

  const check = async () => {
    try {
      const { data } = await engagementApi.checkBirthdayCoupon(couponCode);
      setCoupon(data.coupon);
    } catch (error: any) {
      setCoupon(null);
      Toast.show({ type: 'error', text1: error.response?.data?.message || 'Coupon not found' });
    }
  };

  const redeem = async () => {
    try {
      await engagementApi.redeemBirthdayCoupon({ couponCode, redeemedBy: coupon?.personName });
      setCoupon({ ...coupon, couponUsed: true });
      Toast.show({ type: 'success', text1: 'Coupon redeemed' });
    } catch (error: any) {
      Toast.show({ type: 'error', text1: error.response?.data?.message || 'Redeem failed' });
    }
  };

  return (
    <ScrollView style={styles.wrap}>
      <EngagementHeader title="Birthday Coupon Check" subtitle="Enter the coupon code from the birthday message." />
      <View style={styles.card}>
        <TextInput style={styles.input} placeholder="Coupon code" value={couponCode} onChangeText={(value) => setCouponCode(value.toUpperCase())} />
        <TouchableOpacity style={styles.primary} onPress={check}><Text style={styles.primaryText}>Check coupon</Text></TouchableOpacity>
        {coupon && (
          <View>
            <Text style={styles.cardTitle}>{coupon.personName}</Text>
            <Text style={styles.meta}>{coupon.companyName}</Text>
            <Text style={{ fontSize: 22, fontWeight: '800', color: '#019ee3', marginBottom: 6 }}>Rs.{coupon.price}</Text>
            <View style={styles.badge}><Text style={styles.badgeText}>{coupon.couponUsed ? 'Already used' : 'Available'}</Text></View>
            {!coupon.couponUsed && <TouchableOpacity style={styles.soft} onPress={redeem}><Text style={styles.softText}>Redeem coupon</Text></TouchableOpacity>}
          </View>
        )}
      </View>
    </ScrollView>
  );
};

export default BirthdayCouponScreen;
