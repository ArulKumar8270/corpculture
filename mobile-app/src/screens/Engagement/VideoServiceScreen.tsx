import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Linking } from 'react-native';
import Toast from 'react-native-toast-message';
import * as WebBrowser from 'expo-web-browser';
import { useSelector } from 'react-redux';
import { RootState } from '../../store';
import { engagementApi, pickAndUploadEngagementFile } from '../../services/engagementApi';
import { engagementStyles as styles } from './engagementStyles';
import EngagementHeader from './EngagementHeader';

const PRODUCTS = ['AC', 'Printer', 'Computer', 'Projector', 'CCTV Camera'];
const PAYMENTS = ['UPI or QR', 'Netbanking', 'Cheque', 'Debit or Credit Cards', 'Corpculture Credit'];

const VideoServiceScreen = () => {
  const { token } = useSelector((state: RootState) => state.auth);
  const [settings, setSettings] = useState<any>(null);
  const [companies, setCompanies] = useState<any[]>([]);
  const [companyPeople, setCompanyPeople] = useState<any[]>([]);
  const [companyCases, setCompanyCases] = useState<any[]>([]);
  const [cases, setCases] = useState<any[]>([]);
  const [cheque, setCheque] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({
    customerName: '',
    mobile: '',
    email: '',
    companyId: '',
    companyName: '',
    productType: 'Printer',
    model: '',
    problemSubject: '',
    videoUrl: '',
    paymentRequired: true,
  });

  useEffect(() => {
    engagementApi.videoSettings().then(({ data }) => {
      setSettings(data.settings);
      setForm((prev) => ({ ...prev, paymentRequired: Boolean(data.settings?.videoChargesEnabled) }));
    }).catch(() => {});
    if (!token) {
      setCompanies([]);
      return;
    }
    engagementApi.qrCompanies('', token).then(({ data }) => setCompanies(data.companies || [])).catch(() => setCompanies([]));
  }, [token]);

  const loadCases = async (mobile: string) => {
    if (String(mobile).replace(/\D/g, '').length !== 10) return;
    const { data } = await engagementApi.videoCasesByMobile(mobile, token || undefined);
    setCases(data.cases || []);
  };

  const loadCompany = async (companyId: string) => {
    const { data } = await engagementApi.videoCasesByCompany(companyId, token || undefined);
    setCompanyCases(data.cases || []);
    setCompanyPeople(data.company?.contactPersons || []);
    setForm((prev) => ({ ...prev, companyId, companyName: data.company?.companyName || prev.companyName }));
  };

  const submit = async () => {
    try {
      await engagementApi.createVideoCase(form, token || undefined);
      Toast.show({ type: 'success', text1: 'Video submitted' });
      await loadCases(form.mobile);
      if (form.companyId) await loadCompany(form.companyId);
    } catch (error: any) {
      Toast.show({ type: 'error', text1: error.response?.data?.message || 'Submit failed' });
    }
  };

  const pay = async (item: any, paymentMethod: string, kind: string) => {
    try {
      const { data } = await engagementApi.payVideoCase(item._id, {
        mobile: form.mobile || item.mobile,
        paymentMethod,
        kind,
        chequeNumber: cheque[`${item._id}-${kind}`] || '',
        frontendURL: 'https://corpculture.in',
      });
      if (data.paymentUrl) {
        await WebBrowser.openBrowserAsync(data.paymentUrl);
        if (data.hdfcOrderId) {
          const confirm = await engagementApi.confirmVideoPayment(data.hdfcOrderId);
          Toast.show({ type: confirm.data?.paid ? 'success' : 'info', text1: confirm.data?.paid ? 'Payment successful' : `Payment status: ${confirm.data?.status || 'Pending'}` });
        }
      } else {
        Toast.show({ type: 'success', text1: data.message || 'Payment updated' });
      }
      await loadCases(form.mobile || item.mobile);
    } catch (error: any) {
      Toast.show({ type: 'error', text1: error.response?.data?.message || 'Payment failed' });
    }
  };

  if (settings && settings.videoUploadEnabled === false) {
    return (
      <View style={styles.wrap}>
        <EngagementHeader title="Video Functionality" subtitle="Video upload is currently turned off." />
      </View>
    );
  }

  return (
    <ScrollView style={styles.wrap}>
      <EngagementHeader title="Video Functionality" subtitle="Select a company linked to your login, upload the product video, and complete payment if charges apply." />
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Your companies</Text>
        {!token ? <Text>Login to see companies linked to your account.</Text> : companies.length === 0 ? <Text>No companies are linked to your login.</Text> : companies.map((company) => (
          <TouchableOpacity key={company._id} style={[styles.chip, form.companyId === company._id && styles.chipOn]} onPress={() => loadCompany(company._id).catch(() => {})}>
            <Text style={form.companyId === company._id ? styles.chipOnText : undefined}>{company.companyName}</Text>
          </TouchableOpacity>
        ))}
        {companyPeople.map((person) => (
          <TouchableOpacity key={`${person.mobile}-${person.name}`} style={styles.outline} onPress={() => {
            setForm((prev) => ({ ...prev, customerName: person.name || prev.customerName, mobile: person.mobile || prev.mobile, email: person.email || prev.email }));
            loadCases(person.mobile).catch(() => {});
          }}>
            <Text style={styles.outlineText}>{person.name} · {person.mobile} · {person.designation || '-'}</Text>
          </TouchableOpacity>
        ))}
        {companyCases.length > 0 && <Text style={styles.meta}>{companyCases.length} video case(s) for this company</Text>}
      </View>
      <TextInput style={styles.input} placeholder="Customer name" value={form.customerName} onChangeText={(customerName) => setForm((prev) => ({ ...prev, customerName }))} />
      <TextInput style={styles.input} placeholder="Mobile" value={form.mobile} onChangeText={(mobile) => { setForm((prev) => ({ ...prev, mobile })); loadCases(mobile).catch(() => {}); }} />
      <TextInput style={styles.input} placeholder="Mail ID" value={form.email} onChangeText={(email) => setForm((prev) => ({ ...prev, email }))} />
      {PRODUCTS.map((item) => (
        <TouchableOpacity key={item} style={[styles.chip, form.productType === item && styles.chipOn]} onPress={() => setForm((prev) => ({ ...prev, productType: item }))}>
          <Text style={form.productType === item ? styles.chipOnText : undefined}>{item}</Text>
        </TouchableOpacity>
      ))}
      <TextInput style={styles.input} placeholder="Model" value={form.model} onChangeText={(model) => setForm((prev) => ({ ...prev, model }))} />
      <TextInput style={styles.input} placeholder="Problem subject" value={form.problemSubject} onChangeText={(problemSubject) => setForm((prev) => ({ ...prev, problemSubject }))} />
      <TouchableOpacity style={styles.outline} onPress={async () => {
        const url = await pickAndUploadEngagementFile();
        if (url) setForm((prev) => ({ ...prev, videoUrl: url }));
      }}><Text style={styles.outlineText}>{form.videoUrl ? 'Video uploaded' : 'Upload video'}</Text></TouchableOpacity>
      {settings?.videoChargesEnabled ? <Text style={styles.help}>Payment charges: Rs.{settings.defaultVideoCharge}</Text> : <Text style={styles.help}>No charges applicable</Text>}
      <TouchableOpacity style={styles.primary} onPress={submit}><Text style={styles.primaryText}>Submit video</Text></TouchableOpacity>
      {cases.map((item) => (
        <View key={item._id} style={styles.card}>
          <Text style={styles.cardTitle}>{item.model} · {item.problemSubject}</Text>
          <Text>Payment: {item.paymentStatus} · Status: {item.status}</Text>
          {item.videoUrl ? <TouchableOpacity onPress={() => Linking.openURL(item.videoUrl)}><Text style={styles.link}>Video link</Text></TouchableOpacity> : null}
          <TouchableOpacity onPress={() => setEditing({ ...item })}><Text style={styles.link}>Edit option</Text></TouchableOpacity>
          {item.paymentRequired && item.paymentStatus !== 'Paid' && (
            <View>
              <TextInput style={styles.input} placeholder="Cheque number" value={cheque[`${item._id}-video`] || ''} onChangeText={(value) => setCheque((prev) => ({ ...prev, [`${item._id}-video`]: value }))} />
              <View style={styles.row}>
                {PAYMENTS.filter((method) => method !== 'Corpculture Credit' || settings?.videoCreditOptionEnabled).map((method) => (
                  <TouchableOpacity key={method} style={styles.smallBtn} onPress={() => pay(item, method, 'video')}><Text style={styles.smallBtnText}>{method}</Text></TouchableOpacity>
                ))}
              </View>
            </View>
          )}
          {item.workCompleted === 'No' && (
            <View>
              <Text>Moved to service enquiry. Remaining charge Rs.{item.remainingCharge}</Text>
              {item.remainingPaymentStatus !== 'Paid' && item.remainingCharge > 0 && (
                <View>
                  <TextInput style={styles.input} placeholder="Cheque number" value={cheque[`${item._id}-remaining`] || ''} onChangeText={(value) => setCheque((prev) => ({ ...prev, [`${item._id}-remaining`]: value }))} />
                  <View style={styles.row}>
                    {PAYMENTS.filter((method) => method !== 'Corpculture Credit' || settings?.videoCreditOptionEnabled).map((method) => (
                      <TouchableOpacity key={`r-${method}`} style={styles.smallBtn} onPress={() => pay(item, method, 'remaining')}><Text style={styles.smallBtnText}>{method}</Text></TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}
            </View>
          )}
        </View>
      ))}
      {editing && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Edit video case</Text>
          <TextInput style={styles.input} value={editing.model} onChangeText={(model) => setEditing((prev: any) => ({ ...prev, model }))} placeholder="Model" />
          <TextInput style={styles.input} value={editing.problemSubject} onChangeText={(problemSubject) => setEditing((prev: any) => ({ ...prev, problemSubject }))} placeholder="Problem subject" />
          <TouchableOpacity style={styles.outline} onPress={async () => {
            const url = await pickAndUploadEngagementFile();
            if (url) setEditing((prev: any) => ({ ...prev, videoUrl: url }));
          }}><Text style={styles.outlineText}>Replace video</Text></TouchableOpacity>
          <TouchableOpacity style={styles.primary} onPress={async () => {
            try {
              await engagementApi.editVideoCase(editing._id, { ...editing, mobile: form.mobile || editing.mobile }, token || undefined);
              Toast.show({ type: 'success', text1: 'Video case updated' });
              setEditing(null);
              await loadCases(form.mobile || editing.mobile);
            } catch (error: any) {
              Toast.show({ type: 'error', text1: error.response?.data?.message || 'Update failed' });
            }
          }}><Text style={styles.primaryText}>Save</Text></TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
};

export default VideoServiceScreen;
