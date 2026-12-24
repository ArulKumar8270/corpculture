import React, { useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, ScrollView, View, Linking } from 'react-native';
import { useSelector } from 'react-redux';
import Toast from 'react-native-toast-message';
import { RootState } from '../../store';
import { engagementApi } from '../../services/engagementApi';
import { engagementStyles as styles } from './engagementStyles';
import EngagementHeader from './EngagementHeader';

const MODES = ['Purchase', 'IT', 'Accounts', 'Other'];
const emptyFilters = { fromDate: '', toDate: '', company: '', tokenPerson: '', mobile: '', complaintStatus: '', itReport: '', productDetails: '' };

const QrComplaintsAdminScreen = () => {
  const { token } = useSelector((state: RootState) => state.auth);
  const [filters, setFilters] = useState(emptyFilters);
  const [rows, setRows] = useState<any[]>([]);
  const [sheet, setSheet] = useState<'customer' | 'corpculture'>('corpculture');
  const [editing, setEditing] = useState<any>(null);
  const [sending, setSending] = useState<any>(null);
  const [contacts, setContacts] = useState<any>({
    Purchase: { name: 'Purchase', phone: '', email: '' },
    IT: { name: 'IT Department', phone: '', email: '' },
    Accounts: { name: 'Accounts', phone: '', email: '' },
    Other: { name: 'Other', phone: '', email: '' },
  });

  const load = async (next = filters) => {
    const { data } = await engagementApi.qrComplaints(token || '', next);
    setRows(data.complaints || []);
  };

  useEffect(() => {
    if (!token) return;
    load().catch(() => Toast.show({ type: 'error', text1: 'Failed to load complaints' }));
    engagementApi.adminSettings(token).then(({ data }) => {
      if (data.settings?.departmentContacts) setContacts(data.settings.departmentContacts);
    }).catch(() => {});
  }, [token]);

  return (
    <ScrollView style={styles.wrap}>
      <EngagementHeader title="QR Complaint Excel Sheet" subtitle="Customer excel, Corpculture excel, filters, edit, and Mode of Service send." />
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Department send contacts</Text>
        {MODES.map((mode) => (
          <View key={mode}>
            <Text>{mode}</Text>
            <TextInput style={styles.input} placeholder={`${mode} phone`} value={contacts[mode]?.phone || ''} onChangeText={(phone) => setContacts((prev: any) => ({ ...prev, [mode]: { ...prev[mode], phone } }))} />
            <TextInput style={styles.input} placeholder={`${mode} email`} value={contacts[mode]?.email || ''} onChangeText={(email) => setContacts((prev: any) => ({ ...prev, [mode]: { ...prev[mode], email } }))} />
          </View>
        ))}
        <TouchableOpacity style={styles.primary} onPress={async () => {
          await engagementApi.saveSettings(token || '', { departmentContacts: contacts });
          Toast.show({ type: 'success', text1: 'Department contacts saved' });
        }}><Text style={styles.primaryText}>Save contacts</Text></TouchableOpacity>
      </View>
      {Object.keys(emptyFilters).map((key) => (
        <TextInput key={key} style={styles.input} placeholder={key} value={(filters as any)[key]} onChangeText={(value) => setFilters((prev) => ({ ...prev, [key]: value }))} />
      ))}
      <TouchableOpacity style={styles.primary} onPress={() => load().catch(() => {})}><Text style={styles.primaryText}>Filter</Text></TouchableOpacity>
      <View style={styles.row}>
        <TouchableOpacity style={[styles.chip, sheet === 'customer' && styles.chipOn]} onPress={() => setSheet('customer')}><Text style={sheet === 'customer' ? styles.chipOnText : undefined}>Customer Excel Sheet</Text></TouchableOpacity>
        <TouchableOpacity style={[styles.chip, sheet === 'corpculture' && styles.chipOn]} onPress={() => setSheet('corpculture')}><Text style={sheet === 'corpculture' ? styles.chipOnText : undefined}>Corpculture Excel Sheet</Text></TouchableOpacity>
      </View>
      {rows.map((row) => (
        <View key={row._id} style={styles.card}>
          <Text style={styles.cardTitle}>{row.companyName}</Text>
          <Text>Token Person: {row.tokenPerson || '-'}</Text>
          <Text>Mobile: {row.mobile}</Text>
          <Text>Complaint Box: {row.complaintBox}</Text>
          <Text>IT Report: {row.itReport || '-'}</Text>
          <Text>Mail ID: {row.mailId}</Text>
          <Text>Product Data: {row.productDetails || '-'}</Text>
          <Text>Call Logged Person: {row.callLoggedPerson || row.name}</Text>
          {row.errorImageUrl ? <TouchableOpacity onPress={() => Linking.openURL(row.errorImageUrl)}><Text style={styles.link}>Error Image View</Text></TouchableOpacity> : null}
          {sheet === 'corpculture' && (
            <View>
              <Text>Status: {row.complaintStatus} · Mode: {row.modeOfService} · Edited: {row.customerEdited ? 'Yes' : 'No'}</Text>
              <TouchableOpacity onPress={() => setEditing({ ...row })}><Text style={styles.link}>Edit</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => setSending({ ...row, modeOfService: row.modeOfService || 'IT', contactPerson: row.contactPerson || row.name, sendChannel: 'WhatsApp' })}>
                <Text style={styles.link}>{row.sent ? 'Sent' : 'Send'}</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      ))}
      {editing && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Edit complaint</Text>
          {['tokenPerson', 'callLoggedPerson', 'itReport', 'complaintBox', 'productDetails', 'department', 'locationDetails', 'contactPerson', 'phone', 'mailId'].map((field) => (
            <TextInput key={field} style={styles.input} placeholder={field} value={editing[field] || ''} onChangeText={(value) => setEditing((prev: any) => ({ ...prev, [field]: value }))} />
          ))}
          {['Open', 'In Progress', 'Completed'].map((status) => (
            <TouchableOpacity key={status} style={[styles.chip, editing.complaintStatus === status && styles.chipOn]} onPress={() => setEditing((prev: any) => ({ ...prev, complaintStatus: status }))}>
              <Text style={editing.complaintStatus === status ? styles.chipOnText : undefined}>{status}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity style={styles.primary} onPress={async () => {
            await engagementApi.updateQrComplaint(token || '', editing._id, editing);
            Toast.show({ type: 'success', text1: 'Updated' });
            setEditing(null);
            await load();
          }}><Text style={styles.primaryText}>Save</Text></TouchableOpacity>
        </View>
      )}
      {sending && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Mode of Service</Text>
          <View style={styles.row}>
            {MODES.map((mode) => (
              <TouchableOpacity key={mode} style={[styles.chip, sending.modeOfService === mode && styles.chipOn]} onPress={() => setSending((prev: any) => ({ ...prev, modeOfService: mode }))}>
                <Text style={sending.modeOfService === mode ? styles.chipOnText : undefined}>{mode}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {['companyName', 'contactPerson', 'locationDetails', 'department', 'phone', 'complaintBox', 'mailId', 'tokenPerson'].map((field) => (
            <TextInput key={field} style={styles.input} placeholder={field} value={sending[field] || ''} onChangeText={(value) => setSending((prev: any) => ({ ...prev, [field]: value }))} />
          ))}
          {['WhatsApp', 'Mail', 'SMS'].map((channel) => (
            <TouchableOpacity key={channel} style={[styles.chip, sending.sendChannel === channel && styles.chipOn]} onPress={() => setSending((prev: any) => ({ ...prev, sendChannel: channel }))}>
              <Text style={sending.sendChannel === channel ? styles.chipOnText : undefined}>{channel}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity style={styles.primary} onPress={async () => {
            try {
              const { data } = await engagementApi.sendQrComplaint(token || '', sending._id, sending);
              Toast.show({ type: 'success', text1: data.message });
              if (data.result?.actionUrl) Linking.openURL(data.result.actionUrl).catch(() => {});
              setSending(null);
              await load();
            } catch (error: any) {
              Toast.show({ type: 'error', text1: error.response?.data?.message || 'Send failed' });
            }
          }}><Text style={styles.primaryText}>Send option</Text></TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
};

export default QrComplaintsAdminScreen;
