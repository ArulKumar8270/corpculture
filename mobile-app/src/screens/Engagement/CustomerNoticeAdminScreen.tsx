import React, { useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, ScrollView, View, Linking } from 'react-native';
import { useSelector } from 'react-redux';
import Toast from 'react-native-toast-message';
import { RootState } from '../../store';
import { engagementApi, pickAndUploadEngagementFile } from '../../services/engagementApi';
import { engagementStyles as styles } from './engagementStyles';
import EngagementHeader from './EngagementHeader';

const blankTemplates = () => [1, 2, 3, 4, 5, 6].map((slot) => ({ slot, selected: false, imageUrl: '', videoUrl: '', message: '', date: '' }));

const CustomerNoticeAdminScreen = () => {
  const { token } = useSelector((state: RootState) => state.auth);
  const [companies, setCompanies] = useState<any[]>([]);
  const [notices, setNotices] = useState<any[]>([]);
  const [editingId, setEditingId] = useState('');
  const [sendResults, setSendResults] = useState<any[]>([]);
  const [noticeAutoSend, setNoticeAutoSend] = useState(false);
  const [delivery, setDelivery] = useState<any>({ smtpHost: '', smtpPort: 587, smtpUser: '', smtpPass: '', smtpFrom: '', whatsappToken: '', whatsappPhoneNumberId: '', smsTemplateId: '' });
  const [form, setForm] = useState<any>({
    channels: { whatsapp: true, mail: false, msg: false },
    audience: 'All',
    customerIds: [],
    customerKeys: [],
    templates: blankTemplates(),
    sendMode: 'Manual',
    sendChannel: 'WhatsApp',
  });

  const load = async () => {
    const [companyRes, noticeRes, settingsRes] = await Promise.all([
      engagementApi.companies(token || ''),
      engagementApi.customerNotices(token || ''),
      engagementApi.adminSettings(token || ''),
    ]);
    setCompanies(companyRes.data.companies || []);
    setNotices(noticeRes.data.notices || []);
    setNoticeAutoSend(Boolean(settingsRes.data.settings?.noticeAutoSend));
    setDelivery((prev: any) => ({ ...prev, ...(settingsRes.data.settings?.deliverySettings || {}), smtpPass: '', whatsappToken: '' }));
  };

  useEffect(() => {
    if (token) load().catch(() => Toast.show({ type: 'error', text1: 'Failed to load customer notices' }));
  }, [token]);

  const updateTemplate = (slot: number, patch: any) => {
    setForm((prev: any) => ({ ...prev, templates: prev.templates.map((item: any) => (item.slot === slot ? { ...item, ...patch } : item)) }));
  };

  return (
    <ScrollView style={styles.wrap}>
      <EngagementHeader title="Add and Reminder · Customer Notice Board" subtitle="Type, audience, templates, and manual or automation send." />
      <TouchableOpacity style={styles.outline} onPress={async () => {
        const next = !noticeAutoSend;
        setNoticeAutoSend(next);
        await engagementApi.saveSettings(token || '', { noticeAutoSend: next });
      }}><Text style={styles.outlineText}>{noticeAutoSend ? 'Automation send on' : 'Enable automation send'}</Text></TouchableOpacity>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Mail / WhatsApp / SMS delivery settings</Text>
        {['smtpHost', 'smtpPort', 'smtpUser', 'smtpPass', 'smtpFrom', 'whatsappPhoneNumberId', 'whatsappToken', 'smsTemplateId'].map((field) => (
          <TextInput key={field} style={styles.input} placeholder={field} secureTextEntry={field.toLowerCase().includes('pass') || field.toLowerCase().includes('token')} value={String(delivery[field] || '')} onChangeText={(value) => setDelivery((prev: any) => ({ ...prev, [field]: value }))} />
        ))}
        <TouchableOpacity style={styles.primary} onPress={async () => {
          await engagementApi.saveSettings(token || '', { deliverySettings: delivery });
          Toast.show({ type: 'success', text1: 'Delivery settings saved' });
        }}><Text style={styles.primaryText}>Save delivery settings</Text></TouchableOpacity>
      </View>
      <View style={styles.row}>
        {['whatsapp', 'mail', 'msg'].map((key) => (
          <TouchableOpacity key={key} style={[styles.chip, form.channels[key] && styles.chipOn]} onPress={() => setForm((prev: any) => ({ ...prev, channels: { ...prev.channels, [key]: !prev.channels[key] } }))}>
            <Text style={form.channels[key] ? styles.chipOnText : undefined}>{key.toUpperCase()}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={styles.row}>
        {['All', 'Separate'].map((item) => (
          <TouchableOpacity key={item} style={[styles.chip, form.audience === item && styles.chipOn]} onPress={() => setForm((prev: any) => ({ ...prev, audience: item }))}>
            <Text style={form.audience === item ? styles.chipOnText : undefined}>{item}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {form.audience === 'Separate' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Customer Name</Text>
          {companies.flatMap((company) => (company.contactPersons || []).map((person: any) => {
            const key = `${company._id}:${person.mobile}`;
            const checked = (form.customerKeys || []).some((item: any) => `${item.companyId}:${item.mobile}` === key);
            return (
              <TouchableOpacity key={key} style={[styles.chip, checked && styles.chipOn]} onPress={() => setForm((prev: any) => ({
                ...prev,
                customerIds: checked ? prev.customerIds : [...new Set([...(prev.customerIds || []), company._id])],
                customerKeys: checked
                  ? (prev.customerKeys || []).filter((item: any) => `${item.companyId}:${item.mobile}` !== key)
                  : [...(prev.customerKeys || []), { companyId: company._id, mobile: person.mobile, name: person.name }],
              }))}>
                <Text style={checked ? styles.chipOnText : undefined}>{person.name} · {company.companyName} · {person.mobile}</Text>
              </TouchableOpacity>
            );
          }))}
        </View>
      )}
      {form.templates.map((item: any) => (
        <View key={item.slot} style={styles.card}>
          <TouchableOpacity onPress={() => updateTemplate(item.slot, { selected: !item.selected })}>
            <Text style={styles.cardTitle}>{item.selected ? 'Selected' : 'Select'} template {item.slot}</Text>
          </TouchableOpacity>
          <TextInput style={styles.input} placeholder="MSG" value={item.message} onChangeText={(message) => updateTemplate(item.slot, { message })} />
          <TextInput style={styles.input} placeholder="Date YYYY-MM-DD" value={item.date} onChangeText={(date) => updateTemplate(item.slot, { date })} />
          <TouchableOpacity style={styles.outline} onPress={async () => {
            const url = await pickAndUploadEngagementFile(token || '');
            if (url) updateTemplate(item.slot, { imageUrl: url });
          }}><Text style={styles.outlineText}>{item.imageUrl ? 'Image uploaded' : 'Upload image'}</Text></TouchableOpacity>
          <TouchableOpacity style={styles.outline} onPress={async () => {
            const url = await pickAndUploadEngagementFile(token || '');
            if (url) updateTemplate(item.slot, { videoUrl: url });
          }}><Text style={styles.outlineText}>{item.videoUrl ? 'Video uploaded' : 'Upload video'}</Text></TouchableOpacity>
        </View>
      ))}
      <View style={styles.row}>
        {['Manual', 'Automation'].map((item) => (
          <TouchableOpacity key={item} style={[styles.chip, form.sendMode === item && styles.chipOn]} onPress={() => setForm((prev: any) => ({ ...prev, sendMode: item }))}>
            <Text style={form.sendMode === item ? styles.chipOnText : undefined}>{item} Send</Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={styles.row}>
        {['WhatsApp', 'Mail', 'MSG'].map((item) => (
          <TouchableOpacity key={item} style={[styles.chip, form.sendChannel === item && styles.chipOn]} onPress={() => setForm((prev: any) => ({ ...prev, sendChannel: item }))}>
            <Text style={form.sendChannel === item ? styles.chipOnText : undefined}>{item}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <TouchableOpacity style={styles.primary} onPress={async () => {
        try {
          if (editingId) await engagementApi.updateCustomerNotice(token || '', editingId, form);
          else await engagementApi.createCustomerNotice(token || '', form);
          Toast.show({ type: 'success', text1: 'Notice saved' });
          setEditingId('');
          setForm({ channels: { whatsapp: true, mail: false, msg: false }, audience: 'All', customerIds: [], customerKeys: [], templates: blankTemplates(), sendMode: 'Manual', sendChannel: 'WhatsApp' });
          await load();
        } catch (error: any) {
          Toast.show({ type: 'error', text1: error.response?.data?.message || 'Save failed' });
        }
      }}><Text style={styles.primaryText}>{editingId ? 'Update' : 'Save'} Template</Text></TouchableOpacity>
      {notices.map((notice) => (
        <View key={notice._id} style={styles.card}>
          <Text>{notice.audience} · {notice.sendMode} · {notice.sendChannel || '-'} · {notice.lastSendResult || 'Not sent'}</Text>
          <TouchableOpacity onPress={() => { setEditingId(notice._id); setForm({ ...notice, customerIds: notice.customerIds || [], customerKeys: notice.customerKeys || [], templates: notice.templates?.length ? notice.templates : blankTemplates() }); }}><Text style={styles.link}>Edit</Text></TouchableOpacity>
          <TouchableOpacity onPress={async () => {
            const { data } = await engagementApi.sendCustomerNotice(token || '', notice._id, { sendChannel: form.sendChannel });
            setSendResults(data.results || []);
            Toast.show({ type: 'success', text1: data.message });
            await load();
          }}><Text style={styles.link}>Send</Text></TouchableOpacity>
        </View>
      ))}
      {sendResults.map((item, index) => (
        <View key={`${item.mobile}-${index}`} style={styles.card}>
          <Text>{item.name} · {item.status}</Text>
          {item.actionUrl ? <TouchableOpacity onPress={() => Linking.openURL(item.actionUrl)}><Text style={styles.link}>Open</Text></TouchableOpacity> : null}
        </View>
      ))}
    </ScrollView>
  );
};

export default CustomerNoticeAdminScreen;
