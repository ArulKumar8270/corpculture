import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView } from 'react-native';
import Toast from 'react-native-toast-message';
import { useSelector } from 'react-redux';
import { RootState } from '../../store';
import { engagementApi, pickAndUploadEngagementFile } from '../../services/engagementApi';
import { engagementStyles as styles } from './engagementStyles';
import EngagementHeader from './EngagementHeader';

const QrComplaintEditScreen = () => {
  const { token } = useSelector((state: RootState) => state.auth);
  const [mobile, setMobile] = useState('');
  const [rows, setRows] = useState<any[]>([]);
  const [editing, setEditing] = useState<any>(null);

  const load = async () => {
    try {
      const { data } = await engagementApi.customerQrComplaints({ mobile }, token || undefined);
      setRows(data.complaints || []);
    } catch (error: any) {
      Toast.show({ type: 'error', text1: error.response?.data?.message || 'Unable to load complaints' });
    }
  };

  const save = async () => {
    try {
      await engagementApi.editQrComplaint(editing._id, { ...editing, mobile }, token || undefined);
      Toast.show({ type: 'success', text1: 'Complaint updated on Corpculture excel sheet' });
      setEditing(null);
      await load();
    } catch (error: any) {
      Toast.show({ type: 'error', text1: error.response?.data?.message || 'Update failed' });
    }
  };

  return (
    <ScrollView style={styles.wrap}>
      <EngagementHeader title="Customer Edit Option" subtitle="Enter the mobile number used on the complaint. Edited details appear on the Corpculture excel sheet." />
      <TextInput style={styles.input} placeholder="Mobile number" value={mobile} onChangeText={setMobile} />
      <TouchableOpacity style={styles.primary} onPress={load}><Text style={styles.primaryText}>Find</Text></TouchableOpacity>
      {rows.map((row) => (
        <View key={row._id} style={styles.card}>
          <Text style={styles.cardTitle}>{row.companyName}</Text>
          <Text>Token Person: {row.tokenPerson || '-'}</Text>
          <Text>Complaint Box: {row.complaintBox}</Text>
          <Text>IT Report: {row.itReport || '-'}</Text>
          <Text>Mail ID: {row.mailId}</Text>
          <Text>Product Data: {row.productDetails || '-'}</Text>
          <Text>Call Logged Person: {row.callLoggedPerson || row.name}</Text>
          <TouchableOpacity onPress={() => setEditing({ ...row })}><Text style={styles.link}>Edit</Text></TouchableOpacity>
        </View>
      ))}
      {editing && (
        <View style={styles.card}>
          {['name', 'mailId', 'department', 'productDetails', 'complaintBox', 'otherAddOnBoxes'].map((field) => (
            <TextInput key={field} style={styles.input} placeholder={field} value={editing[field] || ''} onChangeText={(value) => setEditing((prev: any) => ({ ...prev, [field]: value }))} />
          ))}
          <TouchableOpacity style={styles.outline} onPress={async () => {
            const url = await pickAndUploadEngagementFile();
            if (url) setEditing((prev: any) => ({ ...prev, errorImageUrl: url }));
          }}><Text style={styles.outlineText}>Upload error file</Text></TouchableOpacity>
          <TouchableOpacity style={styles.primary} onPress={save}><Text style={styles.primaryText}>Save</Text></TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
};

export default QrComplaintEditScreen;
