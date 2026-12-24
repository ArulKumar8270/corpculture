import React, { useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, ScrollView, View, Linking } from 'react-native';
import { useSelector } from 'react-redux';
import Toast from 'react-native-toast-message';
import { RootState } from '../../store';
import { engagementApi, pickAndUploadEngagementFile } from '../../services/engagementApi';
import { engagementStyles as styles } from './engagementStyles';
import EngagementHeader from './EngagementHeader';

const VideoServiceAdminScreen = () => {
  const { token, user } = useSelector((state: RootState) => state.auth);
  const isEngineer = Number(user?.role) === 3;
  const [settings, setSettings] = useState<any>(null);
  const [cases, setCases] = useState<any[]>([]);
  const [level, setLevel] = useState('');
  const [editing, setEditing] = useState<any>(null);

  const load = async (nextLevel = level) => {
    const [settingsRes, casesRes] = await Promise.all([
      engagementApi.adminSettings(token || ''),
      engagementApi.videoCases(token || '', nextLevel ? { engineerLevel: nextLevel } : {}),
    ]);
    setSettings(settingsRes.data.settings);
    setCases(casesRes.data.cases || []);
  };

  useEffect(() => {
    if (token) load().catch(() => Toast.show({ type: 'error', text1: 'Failed to load video cases' }));
  }, [token, level]);

  const updateCase = async (item: any, patch: any) => {
    try {
      await engagementApi.updateVideoCase(token || '', item._id, patch);
      Toast.show({ type: 'success', text1: 'Updated' });
      await load();
    } catch (error: any) {
      Toast.show({ type: 'error', text1: error.response?.data?.message || 'Update failed' });
    }
  };

  if (!settings) return <View style={styles.wrap}><Text>Loading...</Text></View>;

  return (
    <ScrollView style={styles.wrap}>
      <EngagementHeader title="Video Functionality" subtitle="Upload on/off, charges, engineer levels, edit, and work completion." />
      {!isEngineer && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Menu setting active option</Text>
          <TouchableOpacity style={styles.outline} onPress={() => engagementApi.saveSettings(token || '', { videoUploadEnabled: !settings.videoUploadEnabled }).then(() => load())}>
            <Text style={styles.outlineText}>Video upload {settings.videoUploadEnabled ? 'on' : 'off'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.outline} onPress={() => engagementApi.saveSettings(token || '', { videoChargesEnabled: !settings.videoChargesEnabled }).then(() => load())}>
            <Text style={styles.outlineText}>Payment charges {settings.videoChargesEnabled ? 'on' : 'off'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.outline} onPress={() => engagementApi.saveSettings(token || '', { videoCreditOptionEnabled: !settings.videoCreditOptionEnabled }).then(() => load())}>
            <Text style={styles.outlineText}>Corpculture Credit {settings.videoCreditOptionEnabled ? 'on' : 'off'}</Text>
          </TouchableOpacity>
          <TextInput style={styles.input} keyboardType="numeric" value={String(settings.defaultVideoCharge)} onChangeText={(value) => setSettings((prev: any) => ({ ...prev, defaultVideoCharge: Number(value) }))} />
          <TextInput style={styles.input} keyboardType="numeric" value={String(settings.engineerVisitCharge)} onChangeText={(value) => setSettings((prev: any) => ({ ...prev, engineerVisitCharge: Number(value) }))} />
          <TextInput style={styles.input} keyboardType="numeric" value={String(settings.serviceCharge)} onChangeText={(value) => setSettings((prev: any) => ({ ...prev, serviceCharge: Number(value) }))} />
          <TouchableOpacity style={styles.primary} onPress={() => engagementApi.saveSettings(token || '', settings).then(() => { Toast.show({ type: 'success', text1: 'Video settings saved' }); load(); })}>
            <Text style={styles.primaryText}>Save charges</Text>
          </TouchableOpacity>
        </View>
      )}
      <Text style={styles.cardTitle}>Engineer service level select option</Text>
      <View style={styles.row}>
        {['', 'L1', 'L2', 'L3', 'L4'].map((item) => (
          <TouchableOpacity key={item || 'all'} style={[styles.chip, level === item && styles.chipOn]} onPress={() => setLevel(item)}>
            <Text style={level === item ? styles.chipOnText : undefined}>{item || 'All'}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {cases.map((item) => (
        <View key={item._id} style={styles.card}>
          <Text style={styles.cardTitle}>{item.customerName} · {item.companyName || 'No company'} · {item.productType}</Text>
          <Text>Model: {item.model} · Problem: {item.problemSubject}</Text>
          {item.videoUrl ? <TouchableOpacity onPress={() => Linking.openURL(item.videoUrl)}><Text style={styles.link}>Video link</Text></TouchableOpacity> : null}
          <Text>Payment: {item.paymentStatus} {item.paymentMethod} · Charge Rs.{item.videoCharge}</Text>
          <Text>Work completion: {item.workCompleted || '-'} · Status: {item.status}</Text>
          <View style={styles.row}>
            {['L1', 'L2', 'L3', 'L4'].map((lvl) => (
              <TouchableOpacity key={lvl} style={styles.smallBtn} onPress={() => updateCase(item, { engineerLevel: lvl, engineerName: user?.name })}><Text style={styles.smallBtnText}>{lvl}</Text></TouchableOpacity>
            ))}
            <TouchableOpacity style={styles.smallBtn} onPress={() => setEditing({ ...item })}><Text style={styles.smallBtnText}>Edit option</Text></TouchableOpacity>
            <TouchableOpacity style={styles.smallBtn} onPress={() => updateCase(item, { paymentRequired: !item.paymentRequired })}><Text style={styles.smallBtnText}>{item.paymentRequired ? 'Set no charges' : 'Set payment charges'}</Text></TouchableOpacity>
            <TouchableOpacity style={styles.smallBtn} onPress={() => updateCase(item, { paymentStatus: 'Paid' })}><Text style={styles.smallBtnText}>Mark paid</Text></TouchableOpacity>
            <TouchableOpacity style={styles.smallBtn} onPress={() => updateCase(item, { workCompleted: 'Yes' })}><Text style={styles.smallBtnText}>Work Yes</Text></TouchableOpacity>
            <TouchableOpacity style={styles.smallBtn} onPress={() => updateCase(item, { workCompleted: 'No' })}><Text style={styles.smallBtnText}>Work No</Text></TouchableOpacity>
          </View>
        </View>
      ))}
      {editing && (
        <View style={styles.card}>
          <TextInput style={styles.input} value={editing.model || ''} onChangeText={(model) => setEditing((prev: any) => ({ ...prev, model }))} placeholder="Model" />
          <TextInput style={styles.input} value={editing.problemSubject || ''} onChangeText={(problemSubject) => setEditing((prev: any) => ({ ...prev, problemSubject }))} placeholder="Problem subject" />
          <TouchableOpacity style={styles.outline} onPress={async () => {
            const url = await pickAndUploadEngagementFile(token || '');
            if (url) setEditing((prev: any) => ({ ...prev, videoUrl: url }));
          }}><Text style={styles.outlineText}>Upload video</Text></TouchableOpacity>
          <TouchableOpacity style={styles.primary} onPress={async () => { await updateCase(editing, editing); setEditing(null); }}><Text style={styles.primaryText}>Save</Text></TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
};

export default VideoServiceAdminScreen;
