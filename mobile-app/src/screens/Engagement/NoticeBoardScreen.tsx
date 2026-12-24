import React, { useEffect, useState } from 'react';
import { Text, ScrollView, TouchableOpacity, Image, View, Linking } from 'react-native';
import { engagementApi } from '../../services/engagementApi';
import { engagementStyles as styles } from './engagementStyles';
import EngagementHeader from './EngagementHeader';

const NoticeBoardScreen = () => {
  const [settings, setSettings] = useState<any>(null);
  const [posts, setPosts] = useState<any[]>([]);
  const [boardType, setBoardType] = useState('Sales');
  const [groupId, setGroupId] = useState('');

  useEffect(() => {
    const load = async () => {
      const params = settings?.noticeBoardType === 'Separate' ? { boardType, groupId } : {};
      const { data } = await engagementApi.noticeBoard(params);
      setSettings(data.settings);
      setPosts(data.posts || []);
    };
    load().catch(() => {});
  }, [boardType, groupId, settings?.noticeBoardType]);

  const groups = boardType === 'Sales' ? settings?.salesGroups || [] : settings?.serviceGroups || [];

  return (
    <ScrollView style={styles.wrap}>
      <EngagementHeader title="Notice Board" subtitle="Latest sales and service banners from Corpculture." />
      {settings?.noticeBoardType === 'Separate' && (
        <View style={styles.card}>
          <View style={styles.row}>
            {['Sales', 'Service'].map((item) => (
              <TouchableOpacity key={item} style={[styles.chip, boardType === item && styles.chipOn]} onPress={() => { setBoardType(item); setGroupId(''); }}>
                <Text style={boardType === item ? styles.chipOnText : undefined}>{item}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {groups.filter((group: any) => group.visible !== false).map((group: any) => (
            <TouchableOpacity key={group.id} style={[styles.chip, groupId === group.id && styles.chipOn]} onPress={() => setGroupId(group.id)}>
              <Text style={groupId === group.id ? styles.chipOnText : undefined}>{group.name}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
      {posts.length === 0 && <View style={styles.card}><Text style={styles.meta}>No notices yet.</Text></View>}
      {posts.map((post) => (
        <View key={post._id} style={styles.card}>
          <View style={styles.row}>
            <View style={styles.badge}><Text style={styles.badgeText}>{post.boardType}</Text></View>
            <View style={styles.badge}><Text style={styles.badgeText}>{post.groupName}</Text></View>
            <View style={styles.badge}><Text style={styles.badgeText}>{post.bannerType}</Text></View>
          </View>
          {post.bannerType === 'Typing' && <Text style={[styles.cardTitle, { fontSize: 18 }]}>{post.text}</Text>}
          {post.bannerType === 'Image' && post.imageUrl ? <Image source={{ uri: post.imageUrl }} style={{ width: '100%', height: 180, borderRadius: 12 }} /> : null}
          {post.bannerType === 'Video' && post.videoUrl ? (
            <TouchableOpacity style={styles.outline} onPress={() => Linking.openURL(post.videoUrl)}>
              <Text style={styles.outlineText}>Play video</Text>
            </TouchableOpacity>
          ) : null}
          {post.text && post.bannerType !== 'Typing' ? <Text style={{ marginTop: 8, color: '#4b5563' }}>{post.text}</Text> : null}
        </View>
      ))}
    </ScrollView>
  );
};

export default NoticeBoardScreen;
