import { useAppLanguage } from "../src/AppLanguage";
import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppLanguageProvider } from '../src/AppLanguage';
import BottomNavigation, { TabIcon } from '../src/BottomNavigation';
import dismissKeyboardIfOpen from '../src/dismissKeyboardIfOpen';
import { features } from '../src/features';
import { tabSlideSide } from '../src/TabSlide';
import { colors } from '../src/theme';

export default function RootLayout() {
  return (
    <AppLanguageProvider>
      <AppStack />
    </AppLanguageProvider>
  );
}

function AppStack() {
  const { t } = useAppLanguage();
  const router = useRouter();
  const [keyboardVisible, setKeyboardVisible] = useState(() => Keyboard.isVisible());

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  return (
    <View style={styles.layout}>
      <Stack
        screenOptions={({ route }) => ({
          contentStyle: { backgroundColor: colors.background },
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
          headerBackButtonDisplayMode: 'minimal',
          headerBackVisible: !keyboardVisible,
          headerLeft: keyboardVisible ? ({ canGoBack }) => canGoBack && (
            <Pressable accessibilityRole="button" accessibilityLabel={t("go_back")}
              onPress={() => { if (!dismissKeyboardIfOpen()) router.back(); }} style={styles.homeButton}>
              <View style={styles.backIcon} />
            </Pressable>
          ) : undefined,
          headerShadowVisible: false,
          animation: tabSlideSide((route.params as { tabSlide?: string } | undefined)?.tabSlide)
            ? 'none'
            : 'default',
        })}
      >
        <Stack.Screen name="index" options={{ title: t("where_did_i_put_it"), headerShown: false }} />
        <Stack.Screen name="settings" />
        <Stack.Screen name="language" />
        <Stack.Screen name="storage" options={{ title: t("storage") }} />
        <Stack.Screen name="ask" options={{
          headerShown: features.ask,
          title: t("ask_mom"),
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: '#242422',
          headerShadowVisible: true,
          headerBackVisible: false,
          headerLeft: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("back_to_home")}
              onPress={() => { if (!dismissKeyboardIfOpen()) router.dismissTo('/'); }}
              style={({ pressed }) => [styles.homeButton, pressed && styles.homeButtonPressed]}
            >
              <TabIcon path="/" color={colors.text} />
              <Text style={styles.homeLabel}>{t("home")}</Text>
            </Pressable>
          ),
        }} />
        <Stack.Screen name="folder/[id]" dangerouslySingular options={{ title: t("storage_places") }} />
        <Stack.Screen name="item/new" options={{ title: t("add_items") }} />
        <Stack.Screen name="item/[id]" options={{ title: t("item_details") }} />
      </Stack>
      <BottomNavigation showBanner={!keyboardVisible} />
    </View>
  );
}

const styles = StyleSheet.create({
  layout: { flex: 1, backgroundColor: colors.background },
  homeButton: {
    minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4,
  },
  homeButtonPressed: { opacity: 0.65 },
  homeLabel: { color: colors.text, fontSize: 15, fontWeight: '600' },
  backIcon: { width: 11, height: 11, marginLeft: 5, marginRight: 12, borderLeftWidth: 2, borderBottomWidth: 2, borderColor: colors.text, transform: [{ rotate: '45deg' }] },
});
