import React from 'react';
import { Text, View } from 'react-native';
import { engagementStyles as styles } from './engagementStyles';

const EngagementHeader = ({ title, subtitle, eyebrow = 'Customer services' }: { title: string; subtitle?: string; eyebrow?: string }) => (
  <View style={styles.hero}>
    <Text style={styles.heroEyebrow}>{eyebrow}</Text>
    <Text style={styles.heroTitle}>{title}</Text>
    {subtitle ? <Text style={styles.heroSub}>{subtitle}</Text> : null}
  </View>
);

export default EngagementHeader;
