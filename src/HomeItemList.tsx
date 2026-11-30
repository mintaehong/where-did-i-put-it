import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { listFavoriteItems } from './db/items';
import ItemResult from './ItemResult';
import { colors, screenStyles } from './theme';

export default function HomeItemList({ title, loadItems, emptyTitle, emptyHint }: {
  title: string;
  loadItems: typeof listFavoriteItems;
  emptyTitle: string;
  emptyHint?: string;
}) {
  const [items, setItems] = useState<Awaited<ReturnType<typeof listFavoriteItems>>>();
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

  return (
    <ScrollView contentContainerStyle={screenStyles.content}>
      <Stack.Screen options={{ title }} />
      {failed ? (
        <Pressable accessibilityRole="button" onPress={() => {
          setFailed(false);
          setItems(undefined);
          setAttempt((previous) => previous + 1);
        }} style={styles.empty}>
          <Text style={screenStyles.body}>물건을 불러오지 못했어요. 다시 시도</Text>
        </Pressable>
      ) : !items ? (
        <ActivityIndicator accessibilityLabel="물건 불러오는 중" />
      ) : items.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>{emptyTitle}</Text>
          {emptyHint && <Text style={screenStyles.body}>{emptyHint}</Text>}
        </View>
      ) : (
        <View style={styles.list}>
          {items.map((item, index) => (
            <View key={item.id} style={index > 0 && styles.divider}>
              <ItemResult item={item} />
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  empty: { gap: 4, padding: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
});
