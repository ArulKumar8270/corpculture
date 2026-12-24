import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Linking } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useSelector } from 'react-redux';
import Toast from 'react-native-toast-message';
import { RootState } from '../../store';
import { engagementApi } from '../../services/engagementApi';
import { engagementStyles as styles } from './engagementStyles';
import EngagementHeader from './EngagementHeader';

const WEB_ORIGIN = process.env.EXPO_PUBLIC_WEB_URL || 'https://corpculture.in';

const CompanyQrCodesScreen = () => {
  const { token } = useSelector((state: RootState) => state.auth);
  const [companies, setCompanies] = useState<any[]>([]);
  const [search, setSearch] = useState('');

  const load = async () => {
    try {
      const { data } = await engagementApi.companies(token || '');
      const list = data.companies || [];
      setCompanies(search ? list.filter((item: any) => String(item.companyName || '').toLowerCase().includes(search.toLowerCase())) : list);
    } catch {
      Toast.show({ type: 'error', text1: 'Failed to load companies' });
    }
  };

  useEffect(() => {
    if (token) load();
  }, [token]);

  return (
    <ScrollView style={styles.wrap}>
      <EngagementHeader title="Company-wise QR Code Generation" subtitle="Each company QR opens the customer complaint page." />
      <TextInput style={styles.input} placeholder="Search company" value={search} onChangeText={setSearch} onSubmitEditing={load} />
      <TouchableOpacity style={styles.primary} onPress={load}><Text style={styles.primaryText}>Search</Text></TouchableOpacity>
      {companies.map((company) => {
        const url = `${WEB_ORIGIN}/qr/${company._id}`;
        return (
          <View key={company._id} style={styles.card}>
            <Text style={styles.cardTitle}>{company.companyName}</Text>
            <QRCode value={url} size={140} />
            <Text style={styles.meta}>{url}</Text>
            <TouchableOpacity style={styles.outline} onPress={() => Linking.openURL(url)}><Text style={styles.outlineText}>Open complaint page</Text></TouchableOpacity>
          </View>
        );
      })}
    </ScrollView>
  );
};

export default CompanyQrCodesScreen;
