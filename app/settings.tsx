import Constants from 'expo-constants';
import { Stack, useRouter } from 'expo-router';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { languageLabel, useAppLanguage } from '../src/AppLanguage';
import { colors } from '../src/theme';

const supportEmail = 'als22725@gmail.com';

async function openSupportEmail(errorTitle: string) {
  try {
    await Linking.openURL(`mailto:${supportEmail}`);
  } catch {
    Alert.alert(errorTitle, supportEmail);
  }
}

export default function SettingsScreen() {
  const router = useRouter();
  const { t, preference } = useAppLanguage();

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: t('settings') }} />
      <Text accessibilityRole="header" style={styles.sectionTitle}>{t('general')}</Text>
      <View style={styles.group}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/language')}
          style={({ pressed }) => [styles.row, pressed && styles.pressedRow]}
        >
          <Text style={styles.label}>{t('language')}</Text>
          <Text style={styles.value}>{languageLabel(preference, t)}</Text>
        </Pressable>
      </View>

      <Text accessibilityRole="header" style={styles.sectionTitle}>{t('about')}</Text>
      <View style={styles.group}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('contact')}
          onPress={() => openSupportEmail(t('mail_error'))} style={({ pressed }) => [styles.row, pressed && styles.pressedRow]}>
          <Text style={styles.label}>{t('contact')}</Text>
          <Text style={styles.value} accessible={false}>›</Text>
        </Pressable>
        <View style={styles.divider} />
        <SettingsRow label={t('app_version')} value={Constants.expoConfig?.version} />
      </View>
    </ScrollView>
  );
}

function SettingsRow({ label, value }: { label: string; value?: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      {value && <Text style={styles.value}>{value}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, gap: 12 },
  sectionTitle: { color: colors.muted, fontSize: 14, marginLeft: 2, marginTop: 6 },
  group: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  row: { minHeight: 54, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  label: { flexShrink: 1, color: colors.text, fontSize: 16 },
  value: { color: colors.muted, fontSize: 14 },
  pressedRow: { backgroundColor: colors.primarySoft },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: 16, backgroundColor: colors.border },
});
