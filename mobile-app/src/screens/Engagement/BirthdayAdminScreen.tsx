import React, { useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, ScrollView, View, Linking } from 'react-native';
import { useSelector } from 'react-redux';
import Toast from 'react-native-toast-message';
import { RootState } from '../../store';
import { engagementApi } from '../../services/engagementApi';
import { engagementStyles as styles } from './engagementStyles';
import EngagementHeader from './EngagementHeader';

const BirthdayAdminScreen = () => {
  const { token } = useSelector((state: RootState) => state.auth);
  const [settings, setSettings] = useState<any>(null);
  const [people, setPeople] = useState<any[]>([]);
  const [sends, setSends] = useState<any[]>([]);
  const [couponCode, setCouponCode] = useState('');

  const load = async () => {
    const { data } = await engagementApi.birthdays(token || '');
    setSettings(data.settings);
    setPeople(data.people || []);
    setSends(data.sends || []);
  };

  useEffect(() => {
    if (token) load().catch(() => Toast.show({ type: 'error', text1: 'Failed to load birthday list' }));
  }, [token]);

  const send = async (person: any, channel: string) => {
    try {
      const { data } = await engagementApi.sendBirthday(token || '', { companyId: person.companyId, name: person.name, channel });
      Toast.show({ type: 'success', text1: `Birthday wish ${data.send?.status || 'processed'}` });
      if (data.result?.actionUrl) Linking.openURL(data.result.actionUrl).catch(() => {});
      await load();
    } catch (error: any) {
      Toast.show({ type: 'error', text1: error.response?.data?.message || 'Send failed' });
    }
  };

  if (!settings) return <View style={styles.wrap}><Text>Loading...</Text></View>;

  return (
    <ScrollView style={styles.wrap}>
      <EngagementHeader title="Birthday Message Functionality" subtitle="P1–P5 levels, wish templates, coupons, and send options." />
      {(settings.birthdayLevels || []).map((level: any, index: number) => (
        <View key={level.code} style={styles.card}>
          <Text style={styles.cardTitle}>{level.code}</Text>
          <TextInput style={styles.input} value={level.designation} onChangeText={(designation) => {
            const birthdayLevels = [...settings.birthdayLevels];
            birthdayLevels[index] = { ...level, designation };
            setSettings((prev: any) => ({ ...prev, birthdayLevels }));
          }} />
          <TextInput style={styles.input} keyboardType="numeric" value={String(level.price)} onChangeText={(price) => {
            const birthdayLevels = [...settings.birthdayLevels];
            birthdayLevels[index] = { ...level, price: Number(price) };
            setSettings((prev: any) => ({ ...prev, birthdayLevels }));
          }} />
          <TextInput style={styles.input} keyboardType="numeric" value={String(level.templateId)} onChangeText={(templateId) => {
            const birthdayLevels = [...settings.birthdayLevels];
            birthdayLevels[index] = { ...level, templateId: Number(templateId) };
            setSettings((prev: any) => ({ ...prev, birthdayLevels }));
          }} />
        </View>
      ))}
      <Text style={styles.cardTitle}>Message content</Text>
      <View style={styles.row}>
        {['P1', 'P2', 'P3', 'P4', 'P5'].map((code) => {
          const checked = (settings.birthdayMessageLevels || []).includes(code);
          return (
            <TouchableOpacity key={code} style={[styles.chip, checked && styles.chipOn]} onPress={() => {
              const current = settings.birthdayMessageLevels || [];
              setSettings((prev: any) => ({ ...prev, birthdayMessageLevels: checked ? current.filter((item: string) => item !== code) : [...current, code] }));
            }}>
              <Text style={checked ? styles.chipOnText : undefined}>{code}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {(settings.birthdayTemplates || []).map((template: any, index: number) => (
        <TextInput key={template.id} style={styles.input} multiline value={template.content} onChangeText={(content) => {
          const birthdayTemplates = [...settings.birthdayTemplates];
          birthdayTemplates[index] = { ...template, content };
          setSettings((prev: any) => ({ ...prev, birthdayTemplates }));
        }} />
      ))}
      <Text style={styles.cardTitle}>Birthday wish template</Text>
      {(settings.birthdayWishTemplates || []).map((template: any, index: number) => (
        <View key={template.code}>
          <Text>{index + 1} · {template.code} · Happy Birthday - MSG content</Text>
          <TextInput style={styles.input} multiline value={template.content} onChangeText={(content) => {
            const birthdayWishTemplates = [...settings.birthdayWishTemplates];
            birthdayWishTemplates[index] = { ...template, content };
            setSettings((prev: any) => ({ ...prev, birthdayWishTemplates }));
          }} />
        </View>
      ))}
      {[
        ['birthdayCouponEnabled', 'Coupon code'],
        ['birthdayRandomCoupon', 'Random coupon details'],
        ['birthdayAutoSend', 'Auto send on birthday'],
      ].map(([key, label]) => (
        <TouchableOpacity key={key} style={styles.outline} onPress={() => setSettings((prev: any) => ({ ...prev, [key]: !prev[key] }))}>
          <Text style={styles.outlineText}>{settings[key] ? `${label} on` : label}</Text>
        </TouchableOpacity>
      ))}
      <TouchableOpacity style={styles.primary} onPress={async () => {
        await engagementApi.saveSettings(token || '', settings);
        Toast.show({ type: 'success', text1: 'Birthday settings saved' });
        await load();
      }}><Text style={styles.primaryText}>Save edit option</Text></TouchableOpacity>
      <Text style={styles.cardTitle}>Company List</Text>
      {people.map((person) => (
        <View key={`${person.companyId}-${person.name}-${person.mobile}`} style={[styles.card, person.isToday ? { backgroundColor: '#fff8dc' } : null]}>
          <Text style={styles.cardTitle}>{person.name} · {person.companyName}</Text>
          <Text>{person.designation} · DOB {person.dob || '-'} · Rs.{person.price} · {person.levelCode}</Text>
          {(settings.birthdayMessageLevels || []).includes(person.levelCode) ? (
            <View style={styles.row}>
              {['Mail', 'SMS', 'WhatsApp'].map((channel) => (
                <TouchableOpacity key={channel} style={styles.smallBtn} onPress={() => send(person, channel)}><Text style={styles.smallBtnText}>{channel}</Text></TouchableOpacity>
              ))}
            </View>
          ) : <Text style={styles.meta}>Message off</Text>}
        </View>
      ))}
      <Text style={styles.cardTitle}>Sent wishes</Text>
      {sends.map((item) => (
        <Text key={item._id}>{item.personName} · {item.channel} · {item.couponCode} · {item.status} · {item.couponUsed ? 'Coupon used' : 'Coupon open'}</Text>
      ))}
      <TextInput style={styles.input} placeholder="Redeem coupon code" value={couponCode} onChangeText={(value) => setCouponCode(value.toUpperCase())} />
      <TouchableOpacity style={styles.primary} onPress={async () => {
        try {
          await engagementApi.redeemAdminCoupon(token || '', { couponCode });
          Toast.show({ type: 'success', text1: 'Coupon redeemed' });
          await load();
        } catch (error: any) {
          Toast.show({ type: 'error', text1: error.response?.data?.message || 'Redeem failed' });
        }
      }}><Text style={styles.primaryText}>Redeem</Text></TouchableOpacity>
    </ScrollView>
  );
};

export default BirthdayAdminScreen;
