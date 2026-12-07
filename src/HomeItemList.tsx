import { useAppLanguage } from "./AppLanguage";
import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { listFavoriteItems } from './db/items';
import ItemResult from './ItemResult';
import { colors, screenStyles } from './theme';

type ListedItems = Awaited<ReturnType<typeof listFavoriteItems>>;

export default function HomeItemList({ title, loadItems, emptyTitle, emptyHint }: {
  title: string;
  loadItems: typeof listFavoriteItems;
  emptyTitle: string;
  emptyHint?: string;
}) {
  const { t } = useAppLanguage();
  const [items, setItems] = useState<ListedItems>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    loadItems().then(
      (rows) => {
        if (!active) return;
        setItems(rows);
        setFailed(false);
      },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [attempt, loadItems]));

  const places = new Map<string | undefined, { name: string; items: ListedItems }>();
  for (const item of items ?? []) {
    const root = item.path[0];
    const group = places.get(root?.id);
    if (group) group.items.push(item);
    else places.set(root?.id, { name: root?.name ?? t("location_unknown"), items: [item] });
  }

  return (
    <ScrollView contentContainerStyle={screenStyles.content}>
      <Stack.Screen options={{ title }} />
      {failed ? (
        <Pressable accessibilityRole="button" onPress={() => {
          setFailed(false);
          setItems(undefined);
          setAttempt((previous) => previous + 1);
        }} style={styles.empty}>
          <Text style={screenStyles.body}>{t("couldnt_load_items_try_again")}</Text>
        </Pressable>
      ) : !items ? (
        <ActivityIndicator accessibilityLabel={t("loading_items")} />
      ) : items.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>{emptyTitle}</Text>
          {emptyHint && <Text style={screenStyles.body}>{emptyHint}</Text>}
        </View>
      ) : [...places].map(([id, group]) => (
        <View key={id === undefined ? 'unknown' : `place-${id}`} style={styles.group}>
          <Text accessibilityRole="header" style={styles.placeName}>{group.name}</Text>
          <View style={styles.list}>
            {group.items.map((item, index) => (
              <View key={item.id} style={index > 0 && styles.divider}>
                <ItemResult item={item} />
              </View>
            ))}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  placeName: { color: colors.text, fontSize: 18, fontWeight: '700' },
  list: { borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  empty: { gap: 4, padding: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
});
