import React, { useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, ScrollView } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import { useSelector } from 'react-redux';
import { RootState } from '../../store';
import { engagementApi, pickAndUploadEngagementFile } from '../../services/engagementApi';
import { engagementStyles as styles } from './engagementStyles';
import EngagementHeader from './EngagementHeader';

const CATEGORIES = ['Printer & Toner', 'Computer Service', 'AC', 'CCTV & Network'];

const QrComplaintScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { token } = useSelector((state: RootState) => state.auth);
  const companyId = route.params?.companyId || '';
  const [companies, setCompanies] = useState<any[]>([]);
  const [company, setCompany] = useState<any>(null);
  const [returning, setReturning] = useState(false);
  const [form, setForm] = useState({
    customerKind: '',
    category: '',
    name: '',
    mobile: '',
    mailId: '',
    complaintBox: '',
    errorImageUrl: '',
    department: '',
    productDetails: '',
    otherAddOnBoxes: '',
    companyName: '',
  });

  useEffect(() => {
    const load = async () => {
      if (companyId) {
        const { data } = await engagementApi.qrCompany(companyId);
        setCompany(data.company);
        setForm((prev) => ({ ...prev, companyName: data.company?.companyName || '' }));
      } else if (token) {
        const { data } = await engagementApi.qrCompanies('', token);
        setCompanies(data.companies || []);
      } else {
        setCompanies([]);
      }
    };
    load().catch(() => Toast.show({ type: 'error', text1: 'Unable to load QR page' }));
  }, [companyId, token]);

  const lookupExisting = async (mobile: string) => {
    if (mobile.replace(/\D/g, '').length !== 10) return;
    const { data } = await engagementApi.qrLookup({ mobile, companyId });
    setReturning(Boolean(data.returning));
    if (data.details) {
      setForm((prev) => ({
        ...prev,
        name: data.details.name || prev.name,
        mailId: data.details.mailId || prev.mailId,
        department: data.details.department || prev.department,
        productDetails: data.details.productDetails || prev.productDetails,
      }));
    }
  };

  const submit = async () => {
    try {
      await engagementApi.createQrComplaint({
        ...form,
        companyId: companyId || undefined,
        companyName: company?.companyName || form.companyName || 'Corpculture',
      });
      Toast.show({ type: 'success', text1: 'Complaint sent to IT Department' });
      navigation.navigate('QrComplaintEdit');
    } catch (error: any) {
      Toast.show({ type: 'error', text1: error.response?.data?.message || 'Submit failed' });
    }
  };

  if (!companyId) {
    return (
      <ScrollView style={styles.wrap}>
        <EngagementHeader title="Company-wise QR Complaint" subtitle="Select a company linked to your login to open the customer complaint form." />
        {!token ? (
          <Text>Login to see companies linked to your account.</Text>
        ) : companies.length === 0 ? (
          <Text>No companies are linked to your login.</Text>
        ) : companies.map((item) => (
          <TouchableOpacity key={item._id} style={styles.card} onPress={() => navigation.navigate('QrComplaint', { companyId: item._id })}>
            <Text style={styles.cardTitle}>{item.companyName}</Text>
            <Text>{item.city}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    );
  }

  const shortForm = form.customerKind === 'Existing' && returning;

  return (
    <ScrollView style={styles.wrap}>
      <EngagementHeader title={company?.companyName || 'Customer Complaint'} subtitle="Submit the complaint to the IT Department." />
      <TouchableOpacity onPress={() => navigation.navigate('QrComplaintEdit')}>
        <Text style={styles.link}>Edit existing complaint</Text>
      </TouchableOpacity>
      {['New', 'Existing', 'OneTime'].map((item) => (
        <TouchableOpacity key={item} style={[styles.chip, form.customerKind === item && styles.chipOn]} onPress={() => setForm((prev) => ({ ...prev, customerKind: item }))}>
          <Text style={form.customerKind === item ? styles.chipOnText : undefined}>{item === 'OneTime' ? 'One Time Request' : `${item} Customer`}</Text>
        </TouchableOpacity>
      ))}
      {CATEGORIES.map((item) => (
        <TouchableOpacity key={item} style={[styles.chip, form.category === item && styles.chipOn]} onPress={() => setForm((prev) => ({ ...prev, category: item }))}>
          <Text style={form.category === item ? styles.chipOnText : undefined}>{item}</Text>
        </TouchableOpacity>
      ))}
      <TextInput style={styles.input} placeholder="Mobile No" value={form.mobile} onChangeText={(mobile) => { setForm((prev) => ({ ...prev, mobile })); if (form.customerKind === 'Existing') lookupExisting(mobile).catch(() => {}); }} />
      {!shortForm && (
        <>
          <TextInput style={styles.input} placeholder="Name" value={form.name} onChangeText={(name) => setForm((prev) => ({ ...prev, name }))} />
          <TextInput style={styles.input} placeholder="Mail ID" value={form.mailId} onChangeText={(mailId) => setForm((prev) => ({ ...prev, mailId }))} />
          <TextInput style={styles.input} placeholder="Department" value={form.department} onChangeText={(department) => setForm((prev) => ({ ...prev, department }))} />
          <TextInput style={styles.input} placeholder="Product Details" value={form.productDetails} onChangeText={(productDetails) => setForm((prev) => ({ ...prev, productDetails }))} />
        </>
      )}
      <TextInput style={styles.input} placeholder="Complaint Box" value={form.complaintBox} onChangeText={(complaintBox) => setForm((prev) => ({ ...prev, complaintBox }))} />
      <TouchableOpacity style={styles.outline} onPress={async () => {
        const url = await pickAndUploadEngagementFile();
        if (url) setForm((prev) => ({ ...prev, errorImageUrl: url }));
      }}>
        <Text style={styles.outlineText}>{form.errorImageUrl ? 'Error file uploaded' : 'Error & Complaint Upload'}</Text>
      </TouchableOpacity>
      <TextInput style={styles.input} placeholder="Other Add On Boxes Required" value={form.otherAddOnBoxes} onChangeText={(otherAddOnBoxes) => setForm((prev) => ({ ...prev, otherAddOnBoxes }))} />
      <TouchableOpacity style={styles.primary} onPress={submit}>
        <Text style={styles.primaryText}>Submit to IT Department</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

export default QrComplaintScreen;
