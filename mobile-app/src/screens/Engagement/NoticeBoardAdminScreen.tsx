import React, { useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, ScrollView, View } from 'react-native';
import { useSelector } from 'react-redux';
import Toast from 'react-native-toast-message';
import { RootState } from '../../store';
import { engagementApi, pickAndUploadEngagementFile } from '../../services/engagementApi';
import { engagementStyles as styles } from './engagementStyles';
import EngagementHeader from './EngagementHeader';

const NoticeBoardAdminScreen = () => {
  const { token } = useSelector((state: RootState) => state.auth);
  const [settings, setSettings] = useState<any>(null);
  const [posts, setPosts] = useState<any[]>([]);
  const [form, setForm] = useState({ boardType: 'Sales', groupId: '', groupName: '', bannerType: 'Typing', text: '', imageUrl: '', videoUrl: '' });
  const [newGroup, setNewGroup] = useState({ boardType: 'Sales', name: '' });

  const load = async () => {
    const [settingsRes, postsRes] = await Promise.all([
      engagementApi.adminSettings(token || ''),
      engagementApi.noticePosts(token || ''),
    ]);
    setSettings(settingsRes.data.settings);
    setPosts(postsRes.data.posts || []);
  };

  useEffect(() => {
    if (token) load().catch(() => Toast.show({ type: 'error', text1: 'Failed to load notice board' }));
  }, [token]);

  const saveSettings = async (patch: any) => {
    const { data } = await engagementApi.saveSettings(token || '', patch);
    setSettings(data.settings);
    Toast.show({ type: 'success', text1: 'Menu setting saved' });
  };

  if (!settings) return <View style={styles.wrap}><Text>Loading...</Text></View>;
  const groups = form.boardType === 'Sales' ? settings.salesGroups || [] : settings.serviceGroups || [];

  return (
    <ScrollView style={styles.wrap}>
      <EngagementHeader title="Notice Board Functionality" subtitle="All / Separate menu, sales and service groups, and banner view." />
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Menu Setting Option</Text>
        {['All', 'Separate'].map((type) => (
          <TouchableOpacity key={type} style={[styles.chip, settings.noticeBoardType === type && styles.chipOn]} onPress={() => saveSettings({ noticeBoardType: type })}>
            <Text style={settings.noticeBoardType === type ? styles.chipOnText : undefined}>{type}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {['Sales', 'Service'].map((boardType) => (
        <View key={boardType} style={styles.card}>
          <Text style={styles.cardTitle}>{boardType}</Text>
          {(boardType === 'Sales' ? settings.salesGroups : settings.serviceGroups).map((group: any) => (
            <TouchableOpacity key={group.id} style={styles.outline} onPress={() => {
              const key = boardType === 'Sales' ? 'salesGroups' : 'serviceGroups';
              const next = (settings[key] || []).map((item: any) => item.id === group.id ? { ...item, visible: item.visible === false } : item);
              saveSettings({ [key]: next });
            }}>
              <Text style={styles.outlineText}>{group.name} · {group.visible === false ? 'Hidden' : 'Visible'}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ))}
      <TextInput style={styles.input} placeholder="Add group" value={newGroup.name} onChangeText={(name) => setNewGroup((prev) => ({ ...prev, name }))} />
      <View style={styles.row}>
        {['Sales', 'Service'].map((item) => (
          <TouchableOpacity key={item} style={[styles.chip, newGroup.boardType === item && styles.chipOn]} onPress={() => setNewGroup((prev) => ({ ...prev, boardType: item }))}>
            <Text style={newGroup.boardType === item ? styles.chipOnText : undefined}>{item}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <TouchableOpacity style={styles.primary} onPress={async () => {
        if (!newGroup.name.trim()) return;
        const key = newGroup.boardType === 'Sales' ? 'salesGroups' : 'serviceGroups';
        await saveSettings({ [key]: [...(settings[key] || []), { id: `${Date.now()}`, name: newGroup.name.trim(), visible: true }] });
        setNewGroup((prev) => ({ ...prev, name: '' }));
      }}><Text style={styles.primaryText}>Add Group</Text></TouchableOpacity>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Banner View</Text>
        {['Sales', 'Service'].map((item) => (
          <TouchableOpacity key={item} style={[styles.chip, form.boardType === item && styles.chipOn]} onPress={() => setForm((prev) => ({ ...prev, boardType: item, groupId: '', groupName: '' }))}>
            <Text style={form.boardType === item ? styles.chipOnText : undefined}>{item}</Text>
          </TouchableOpacity>
        ))}
        {groups.map((group: any) => (
          <TouchableOpacity key={group.id} style={[styles.chip, form.groupId === group.id && styles.chipOn]} onPress={() => setForm((prev) => ({ ...prev, groupId: group.id, groupName: group.name }))}>
            <Text style={form.groupId === group.id ? styles.chipOnText : undefined}>{group.name}</Text>
          </TouchableOpacity>
        ))}
        {['Typing', 'Image', 'Video'].map((item) => (
          <TouchableOpacity key={item} style={[styles.chip, form.bannerType === item && styles.chipOn]} onPress={() => setForm((prev) => ({ ...prev, bannerType: item }))}>
            <Text style={form.bannerType === item ? styles.chipOnText : undefined}>{item}</Text>
          </TouchableOpacity>
        ))}
        <TextInput style={styles.input} placeholder="Typing / caption" value={form.text} onChangeText={(text) => setForm((prev) => ({ ...prev, text }))} />
        {form.bannerType !== 'Typing' && (
          <TouchableOpacity style={styles.outline} onPress={async () => {
            const url = await pickAndUploadEngagementFile(token || '');
            if (!url) return;
            setForm((prev) => ({ ...prev, [form.bannerType === 'Image' ? 'imageUrl' : 'videoUrl']: url }));
          }}><Text style={styles.outlineText}>Upload {form.bannerType}</Text></TouchableOpacity>
        )}
        <TouchableOpacity style={styles.primary} onPress={async () => {
          await engagementApi.createNoticePost(token || '', form);
          Toast.show({ type: 'success', text1: 'Notice added' });
          await load();
        }}><Text style={styles.primaryText}>Publish to Notice Board</Text></TouchableOpacity>
      </View>
      {posts.map((post) => (
        <View key={post._id} style={styles.card}>
          <Text>{post.boardType} · {post.groupName} · {post.bannerType} · {post.visible === false ? 'Hidden' : 'Visible'}</Text>
          <Text>{post.text}</Text>
          <TouchableOpacity onPress={async () => {
            await engagementApi.updateNoticePost(token || '', post._id, { visible: post.visible === false });
            await load();
          }}><Text style={styles.link}>{post.visible === false ? 'Show' : 'Hide'}</Text></TouchableOpacity>
          <TouchableOpacity onPress={async () => {
            await engagementApi.deleteNoticePost(token || '', post._id);
            await load();
          }}><Text style={styles.link}>Delete</Text></TouchableOpacity>
        </View>
      ))}
    </ScrollView>
  );
};

export default NoticeBoardAdminScreen;
