import { useAppLanguage } from "./AppLanguage";
import { useFocusEffect } from 'expo-router';
import { HeaderHeightContext } from 'expo-router/react-navigation';
import { useCallback, useContext, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { searchItems } from './db/items';
import ItemResult from './ItemResult';
import { colors, screenStyles } from './theme';

export function useLocationSearch() {
  const [input, setInput] = useState('');
  const [searchBottom, setSearchBottom] = useState(0);
  const [searchScrollTop, setSearchScrollTop] = useState(0);
  const scrollTop = useRef(0);
  const query = input.trim();

  return {
    input,
    query,
    scrollTop,
    resultsTop: Math.max(0, searchBottom - searchScrollTop + 4),
    onChangeInput: (value: string) => {
      setSearchScrollTop(scrollTop.current);
      setInput(value);
    },
    onSearchLayout: ({ nativeEvent: { layout } }: LayoutChangeEvent) => setSearchBottom(layout.y + layout.height),
    onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollTop.current = nativeEvent.contentOffset.y;
      if (query) setSearchScrollTop(scrollTop.current);
    },
  };
}

export function ItemSearchOverlay({ locationId, query, top }: { locationId: string; query: string; top: number }) {
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={headerHeight} pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <View pointerEvents="box-none" style={styles.overlayContent}>
        <View pointerEvents="box-none" style={[styles.overlayResults, { top }]}>
          <ItemSearchResults locationId={locationId} query={query} />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

export default function ItemSearch({ locationName, input, onChangeInput, onLayout }: {
  locationName: string;
  input: string;
  onChangeInput: (value: string) => void;
  onLayout: (event: LayoutChangeEvent) => void;
}) {
  const { t } = useAppLanguage();
  const searchLabel = t("find_items_in", locationName);
  return (
    <View onLayout={onLayout}>
      <View style={styles.searchBar}>
        <View style={styles.searchIcon} accessible={false} importantForAccessibility="no-hide-descendants">
          <View style={styles.searchLens} />
          <View style={styles.searchHandle} />
        </View>
        <TextInput
          accessibilityLabel={searchLabel}
          placeholder={searchLabel}
          placeholderTextColor={colors.muted}
          value={input}
          onChangeText={onChangeInput}
          onSubmitEditing={Keyboard.dismiss}
          returnKeyType="search"
          style={styles.input}
        />
        {input !== '' && (
          <Pressable accessibilityRole="button" accessibilityLabel={t("clear_search")} onPress={() => onChangeInput('')} style={styles.clearButton}>
            <Text style={styles.clearIcon}>×</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

export function ItemSearchResults({ locationId, query }: { locationId: string; query: string }) {
  const { t } = useAppLanguage();
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<{
    query: string;
    locationId: string;
    items: Awaited<ReturnType<typeof searchItems>> | null;
  }>();
  const result = response?.query === query && response.locationId === locationId ? response : undefined;

  useFocusEffect(useCallback(() => {
    let active = true;
    const timer = setTimeout(() => {
      searchItems(query, locationId).then(
        (items) => { if (active) setResponse({ query, locationId, items }); },
        () => { if (active) setResponse({ query, locationId, items: null }); },
      );
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, locationId, attempt]));

  return (
    <View style={styles.resultsPanel}>
      <ScrollView style={styles.resultScroll} keyboardShouldPersistTaps="never">
        {!result ? (
          <ActivityIndicator accessibilityLabel={t("looking_for_items")} style={styles.loading} />
        ) : result.items === null ? (
          <Pressable accessibilityRole="button" onPress={() => {
            setResponse(undefined);
            setAttempt((value) => value + 1);
          }} style={styles.result}>
            <Text style={styles.message}>{t("search_failed_try_again")}</Text>
          </Pressable>
        ) : result.items.length === 0 ? (
          <View style={styles.empty} accessibilityLiveRegion="polite">
            <Text style={styles.emptyTitle}>{t("no_matching_items_in_this_place")}</Text>
            <Text style={styles.message}>{t("try_searching_for_a_different_name")}</Text>
          </View>
        ) : result.items.map((item, index) => (
          <View key={item.id} style={index > 0 && styles.resultDivider}>
            <ItemResult item={item} highlight={query} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  overlayContent: { flex: 1 },
  overlayResults: { position: 'absolute', left: screenStyles.content.padding, right: screenStyles.content.padding, bottom: 8 },
  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8, padding: 4, paddingLeft: 8,
    borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  searchIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.primarySoft },
  searchLens: { position: 'absolute', top: 8, left: 8, width: 12, height: 12, borderRadius: 6, borderWidth: 1.5, borderColor: colors.muted },
  searchHandle: {
    position: 'absolute', top: 20, left: 18, width: 7, height: 1.5,
    borderRadius: 1, backgroundColor: colors.muted, transform: [{ rotate: '45deg' }],
  },
  input: { flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: 2, fontSize: 16, color: colors.text },
  clearButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  clearIcon: { color: colors.muted, fontSize: 22 },
  resultsPanel: {
    flexShrink: 1, maxHeight: 320, borderRadius: 14, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border, elevation: 3,
    shadowColor: colors.text, shadowOpacity: 0.13, shadowRadius: 8, shadowOffset: { width: 0, height: 4 },
  },
  resultScroll: { flexGrow: 0, flexShrink: 1, borderRadius: 13 },
  resultDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  loading: { padding: 14 },
  empty: { gap: 4, padding: 14 },
  emptyTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  result: { minHeight: 44, justifyContent: 'center', padding: 14 },
  message: { color: colors.muted, fontSize: 14, lineHeight: 20 },
});
