import { useAppLanguage } from "../src/AppLanguage";
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Button, Keyboard, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import DeleteFolderAction from '../src/DeleteFolderAction';
import LocationContents from '../src/LocationContents';
import ItemSearch, { ItemSearchOverlay, useLocationSearch } from '../src/ItemSearch';
import { listRootFolders } from '../src/db/folders';
import TabSlide from '../src/TabSlide';
import { colors, screenStyles } from '../src/theme';

type FolderList =
  | { status: 'loading' | 'error' }
  | { status: 'ready'; folders: Awaited<ReturnType<typeof listRootFolders>> };

const storageTopPadding = 8;

export default function StorageScreen() {
  const { t } = useAppLanguage();
  const [result, setResult] = useState<FolderList>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const search = useLocationSearch();
  const [menuTop, setMenuTop] = useState<number | null>(null);
  const triggerBottom = useRef(storageTopPadding + 44);
  const router = useRouter();
  const { locationId: selectedId } = useLocalSearchParams<{ locationId?: string }>();
  const roots = result.status === 'ready' ? result.folders : [];
  const selected = roots.find((folder) => folder.id === selectedId) ?? roots[0];
  const showLocations = menuTop !== null && roots.length > 1;
  const { query } = search;

  const closeLocations = useCallback(() => setMenuTop(null), []);

  useEffect(() => {
    if (!showLocations) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      closeLocations();
      return true;
    });
    return () => subscription.remove();
  }, [closeLocations, showLocations]);

  useFocusEffect(useCallback(() => {
    let active = true;
    listRootFolders().then(
      (folders) => {
        if (active) setResult({ status: 'ready', folders });
      },
      () => {
        if (active) setResult({ status: 'error' });
      },
    );
    return () => {
      active = false;
      closeLocations();
    };
  }, [attempt, closeLocations]));

  return (
    <TabSlide>
      <View style={styles.screen}>
        <ScrollView
          contentContainerStyle={[screenStyles.content, styles.content]}
          keyboardShouldPersistTaps="never"
          scrollEnabled={!query}
          accessibilityElementsHidden={showLocations}
          importantForAccessibility={showLocations ? 'no-hide-descendants' : 'auto'}
          onScroll={search.onScroll}
          scrollEventThrottle={16}
        >
          <View style={styles.locationHeader} onLayout={({ nativeEvent: { layout } }) => {
            triggerBottom.current = layout.y + layout.height;
          }}>
            {selected && roots.length > 1 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("switch_storage_place_current", selected.name)}
                accessibilityState={{ expanded: showLocations }}
                onPress={() => {
                  Keyboard.dismiss();
                  setMenuTop(Math.max(4, triggerBottom.current - search.scrollTop.current + 6));
                }}
                style={({ pressed }) => [styles.locationTrigger, pressed && styles.pressed]}
              >
                <Text style={[screenStyles.heading, styles.triggerName]}>{selected.name}</Text>
                <View style={styles.triggerIcon} importantForAccessibility="no-hide-descendants">
                  <View style={styles.chevron} />
                </View>
              </Pressable>
            ) : (
              <Text accessibilityRole="header" style={[screenStyles.heading, styles.triggerName]}>{selected?.name ?? t("storage_places")}</Text>
            )}
            {selected && (
              <DeleteFolderAction
                key={selected.id}
                root
                id={selected.id}
                name={selected.name}
                coverPath={selected.coverPath}
                onDeleted={() => {
                  setResult({ status: 'ready', folders: roots.filter((folder) => folder.id !== selected.id) });
                  search.onChangeInput('');
                  router.dismissTo('/');
                }}
              />
            )}
          </View>
          {selected && (
            <ItemSearch
              locationName={selected.name}
              input={search.input}
              onChangeInput={search.onChangeInput}
              onLayout={search.onSearchLayout}
            />
          )}
          {result.status === 'loading' && <ActivityIndicator accessibilityLabel={t("loading_storage")} />}
          {result.status === 'error' && (
            <>
              <Text style={screenStyles.body}>{t("couldnt_load_your_storage")}</Text>
              <Button title={t("try_again")} onPress={() => {
                setResult({ status: 'loading' });
                setAttempt((previous) => previous + 1);
              }} />
            </>
          )}
          {result.status === 'ready' && !selected && (
            <Text style={screenStyles.body}>{t("you_havent_added_any_storage_places_yet")}</Text>
          )}
          {selected && (
            <View style={[styles.collections, query !== '' && styles.dimmedCollections]}>
              <LocationContents key={selected.id} id={selected.id} name={selected.name} />
            </View>
          )}
        </ScrollView>
        {selected && query !== '' && !showLocations && (
          <ItemSearchOverlay locationId={selected.id} query={query} top={search.resultsTop} />
        )}
        {showLocations && (
          <View style={StyleSheet.absoluteFill} accessibilityViewIsModal onAccessibilityEscape={closeLocations}>
            <Pressable accessibilityRole="button" accessibilityLabel={t("close_place_list")} style={StyleSheet.absoluteFill} onPress={closeLocations} />
            <View pointerEvents="box-none" style={[styles.menuPosition, { top: menuTop }]}>
              <View style={styles.menu}>
                <ScrollView style={styles.locationList}>
                  {roots.map((folder) => {
                    const active = folder.id === selected?.id;
                    return (
                      <Pressable
                        key={folder.id}
                        accessibilityRole="button"
                        accessibilityLabel={folder.name}
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          closeLocations();
                          if (!active) router.setParams({ locationId: folder.id });
                        }}
                        style={({ pressed }) => [styles.location, active && styles.selectedLocation, pressed && styles.pressed]}
                      >
                        <Text style={[styles.locationName, active && styles.selectedName]}>{folder.name}</Text>
                        {active && <Text style={styles.check}>✓</Text>}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            </View>
          </View>
        )}
      </View>
    </TabSlide>
  );
}

const styles = StyleSheet.create({
  collections: { gap: screenStyles.content.gap },
  dimmedCollections: { opacity: 0.69 },
  screen: { flex: 1 },
  content: { paddingTop: storageTopPadding, gap: 8 },
  locationHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  locationTrigger: { flexShrink: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 },
  triggerName: { flexShrink: 1, fontSize: 24 },
  triggerIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  chevron: {
    width: 8, height: 8, marginTop: -3, borderRightWidth: 2, borderBottomWidth: 2,
    borderColor: colors.text, transform: [{ rotate: '45deg' }],
  },
  menuPosition: { position: 'absolute', left: screenStyles.content.padding, right: screenStyles.content.padding, bottom: 12 },
  menu: {
    flexShrink: 1, maxHeight: 320, backgroundColor: colors.surface, borderRadius: 14, padding: 4,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, elevation: 5,
    shadowColor: '#2E211C', shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: 5 },
  },
  locationList: { flexGrow: 0, flexShrink: 1 },
  location: {
    minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10,
  },
  selectedLocation: { backgroundColor: colors.primarySoft },
  locationName: { flex: 1, color: colors.text, fontSize: 16 },
  selectedName: { fontWeight: '700' },
  check: { color: '#69511B', fontSize: 17, fontWeight: '700' },
  pressed: { opacity: 0.65 },
});
