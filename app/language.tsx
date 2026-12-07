import { Stack } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { languageLabel, languageOptions, useAppLanguage } from '../src/AppLanguage';
import { colors } from '../src/theme';

export default function LanguageScreen() {
  const { t, preference, setPreference } = useAppLanguage();

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: t('language_settings') }} />
      {languageOptions.map((option) => {
        const selected = option === preference;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityLabel={languageLabel(option, t)}
            accessibilityState={{ checked: selected }}
            onPress={() => setPreference(option)}
            style={({ pressed }) => [styles.row, pressed && styles.pressed, selected && styles.selected]}
          >
            <Text style={styles.label}>{languageLabel(option, t)}</Text>
            {selected && <Text style={styles.check} accessible={false}>✓</Text>}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, gap: 10 },
  row: { minHeight: 54, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  pressed: { backgroundColor: colors.primarySoft },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
  label: { color: colors.text, fontSize: 16 },
  check: { color: colors.text, fontSize: 17, fontWeight: '600' },
});
