import { useAppLanguage } from "../src/AppLanguage";
import { Link, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import EditableName from '../src/EditableName';
import FolderCoverSheet from '../src/FolderCoverSheet';
import ParcelMark from '../src/ParcelMark';
import { listRootChildFolders, listRootFolders, renameFolder } from '../src/db/folders';
import { listRecentItemsByLocation } from '../src/db/items';
import { features } from '../src/features';
import { itemPhotoUri } from '../src/itemPhotoFiles';
import { placeIconForCover } from '../src/placeCovers';
import StorageIconView from '../src/StorageIconView';
import TabSlide from '../src/TabSlide';
import { colors, screenStyles } from '../src/theme';

export default function HomeScreen() {
  const { t } = useAppLanguage();
  const router = useRouter();
  return (
    <TabSlide>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="never">
          <View style={styles.wordmark}>
            <Image source={require('../assets/app-logo-header.png')} resizeMode="contain" style={styles.logo} />
            <Text accessibilityRole="header" style={[styles.heading, styles.wordmarkTitle]}>{t("where_did_i_put_it")}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t("settings")} onPress={() => router.push('/settings')}
              style={({ pressed }) => [styles.settingsButton, pressed && styles.settingsButtonPressed]}>
              <Text style={styles.settingsIcon}>⚙︎</Text>
            </Pressable>
          </View>
          {features.ask && (
            <Link href="/ask" asChild>
              <Pressable accessibilityRole="link" accessibilityLabel={t("ask_mom")} style={styles.askEntry}>
                <View style={styles.askLayout}>
                  <View style={styles.askIllustration} importantForAccessibility="no-hide-descendants">
                    <Image source={require('../assets/mom-banner.png')} resizeMode="contain" style={styles.momImage} />
                  </View>
                  <View style={styles.askCopy}>
                    <Text style={styles.askMessage}>{t("ask_mom")}</Text>
                    <Text style={styles.askSupport}>{t("try_where_is_my_passport")}</Text>
                  </View>
                  <View style={styles.askButton}>
                    <Text allowFontScaling={false} style={styles.askArrow}>→</Text>
                  </View>
                </View>
              </Pressable>
            </Link>
          )}
          <HomePlaces />
        </ScrollView>
      </SafeAreaView>
    </TabSlide>
  );
}

function HomePlaces() {
  const { t } = useAppLanguage();
  const router = useRouter();
  const { fontScale } = useWindowDimensions();
  const shortcutCellStyle = StyleSheet.flatten([styles.shortcutCell, { height: Math.max(86, 50 + 36 * fontScale) }]);
  const [places, setPlaces] = useState<Awaited<ReturnType<typeof listRootFolders>> | null>();
  const [recentItems, setRecentItems] = useState<Awaited<ReturnType<typeof listRecentItemsByLocation>>>();
  const [childFolders, setChildFolders] = useState<Awaited<ReturnType<typeof listRootChildFolders>>>();
  const [attempt, setAttempt] = useState(0);
  const [editingId, setEditingId] = useState<string>();
  const [coverId, setCoverId] = useState<string>();
  const editingPlace = places?.find((place) => place.id === editingId);
  const coverPlace = places?.find((place) => place.id === coverId);

  useFocusEffect(useCallback(() => {
    let active = true;
    listRootFolders().then(
      (folders) => { if (active) setPlaces(folders); },
      () => { if (active) setPlaces(null); },
    );
    listRecentItemsByLocation().then(
      (rows) => { if (active) setRecentItems(rows); },
      () => { if (active) setRecentItems(undefined); },
    );
    listRootChildFolders().then(
      (rows) => { if (active) setChildFolders(rows); },
      () => { if (active) setChildFolders(undefined); },
    );
    return () => { active = false; };
  }, [attempt]));

  return (
    <>
      <View style={styles.shortcuts}>
        <View style={styles.shortcutRow}>
          <Link href="/item/new" asChild>
            <Pressable accessibilityRole="link" accessibilityLabel={t("add_items")} style={shortcutCellStyle}>
              {({ pressed }) => <ShortcutFace label={t("add_items")} pressed={pressed} icon={
                <>
                  <ParcelMark />
                  <Text style={styles.shortcutPlus}>＋</Text>
                </>
              } />}
            </Pressable>
          </Link>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("add_a_place")}
            disabled={!Array.isArray(places) || Boolean(editingPlace)}
            style={shortcutCellStyle}
            onPress={() => router.push('/place/new')}
          >
            {({ pressed }) => <ShortcutFace label={t("add_a_place")} pressed={pressed} icon={
              <View style={styles.shortcutFolder}>
                <View style={styles.shortcutFolderTab} />
                <View style={styles.shortcutFolderBody} />
              </View>
            } />}
          </Pressable>
        </View>
        <View style={styles.shortcutRow}>
          <Link href="/recent" asChild>
            <Pressable accessibilityRole="link" accessibilityLabel={t("recent_items")} style={shortcutCellStyle}>
              {({ pressed }) => <ShortcutFace label={t("recent_items")} pressed={pressed} icon={
                <View style={styles.shortcutClock}>
                  <View style={styles.shortcutClockHands} />
                </View>
              } />}
            </Pressable>
          </Link>
          <Link href="/favorites" asChild>
            <Pressable accessibilityRole="link" accessibilityLabel={t("favorites")} style={shortcutCellStyle}>
              {({ pressed }) => <ShortcutFace label={t("favorites")} pressed={pressed} icon={<Text style={styles.shortcutStar}>☆</Text>} />}
            </Pressable>
          </Link>
        </View>
      </View>
      <View style={styles.places}>
        <View style={styles.placeHeader}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>{t("storage_places")}</Text>
          {Array.isArray(places) && !editingPlace && (
            <Pressable accessibilityRole="button" accessibilityLabel={t("add_a_storage_place")} onPress={() => router.push('/place/new')} style={styles.action}>
              <Text style={styles.addLabel}>{t("plus_add_a_place")}</Text>
            </Pressable>
          )}
        </View>
        {places === undefined ? (
          <ActivityIndicator accessibilityLabel={t("loading_storage_places")} />
        ) : places === null ? (
          <Pressable accessibilityRole="button" onPress={() => {
            setPlaces(undefined);
            setAttempt((previous) => previous + 1);
          }}>
            <Text style={styles.link}>{t("reload_storage_places")}</Text>
          </Pressable>
        ) : places.length === 0 ? (
          <Text style={screenStyles.body}>{t("you_havent_added_any_storage_places_yet")}</Text>
        ) : (
          <View style={styles.placeList}>
            {places.map((place) => {
              const folders = childFolders?.filter((folder) => folder.locationId === place.id) ?? [];
              const previews = recentItems?.filter((item) => item.locationId === place.id) ?? [];
              const itemCount = previews[0]?.itemCount ?? 0;
              const spaceNames = folders.slice(0, 2).map((folder) => folder.name).join(' · ');
              const moreSpaces = folders.length - 2;
              const coverPath = place.coverPath;
              return (
                <View key={place.id} style={styles.placeRow} testID="home-place-row">
                  <View style={styles.placeMain}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t("change_place_cover", place.name)}
                      disabled={Boolean(editingPlace)}
                      onPress={() => setCoverId(place.id)}
                    >
                      <View style={styles.placeCover} importantForAccessibility="no-hide-descendants">
                        {coverPath?.startsWith('place-covers/') ? (
                          <Image source={{ uri: itemPhotoUri(coverPath) }} resizeMode="cover" style={styles.coverImage} />
                        ) : <StorageIconView icon={placeIconForCover(coverPath)} />}
                      </View>
                      <View style={styles.coverBadge} importantForAccessibility="no-hide-descendants">
                        <Text allowFontScaling={false} style={styles.coverChangeIcon}>↻</Text>
                      </View>
                    </Pressable>
                    <View style={styles.placeDetails}>
                      <View style={styles.placeNameRow}>
                        {editingId === place.id ? (
                          <View style={styles.placeEditor}>
                            <EditableName
                              id={place.id}
                              name={place.name}
                              inputLabel={t("new_place_name")}
                              inputStyle={styles.placeName}
                              persistName={renameFolder}
                              startEditing
                              onCancel={() => setEditingId(undefined)}
                              onSaved={(name) => {
                                setPlaces((previous) => previous && previous.map((entry) =>
                                  entry.id === place.id ? { ...entry, name } : entry));
                                setEditingId(undefined);
                              }}
                            />
                          </View>
                        ) : (
                          <>
                            <Link href={{ pathname: '/storage', params: { locationId: place.id } }} style={styles.placeName} numberOfLines={2}>
                              {place.name}
                            </Link>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={t("rename_place", place.name)}
                              disabled={Boolean(editingPlace)}
                              onPress={() => setEditingId(place.id)}
                              style={styles.editPlace}
                            >
                              <Text allowFontScaling={false} style={styles.editIcon}>✎</Text>
                            </Pressable>
                            <Link href={{ pathname: '/storage', params: { locationId: place.id } }} asChild>
                              <Pressable accessibilityRole="link" accessibilityLabel={t("open_place", place.name)} style={styles.arrowButton}>
                                <Text style={styles.placeArrow}>›</Text>
                              </Pressable>
                            </Link>
                          </>
                        )}
                      </View>
                      {recentItems !== undefined && <Text style={styles.placeCount}>{t("item_count", itemCount)}</Text>}
                      {folders.length > 0 && (
                        <View style={styles.placeSpaces} accessible accessibilityLabel={t("spaces", spaceNames, moreSpaces > 0 ? t("more_spaces_spoken", moreSpaces) : '')}>
                          <View style={styles.spacePin} importantForAccessibility="no" />
                          <Text numberOfLines={1} style={styles.spaceNames}>{spaceNames}</Text>
                          {moreSpaces > 0 && <Text style={styles.placeCount}>+{moreSpaces}</Text>}
                        </View>
                      )}
                    </View>
                  </View>
                  {previews.length > 0 ? (
                    <RecentPreviews items={previews} />
                  ) : recentItems !== undefined && (
                    <View style={styles.emptyPlace}>
                      <Text style={styles.emptyText}>{t("no_items_yet")}</Text>
                      <Link href={{ pathname: '/item/new', params: { folderId: place.id } }} asChild>
                        <Pressable accessibilityRole="link" accessibilityLabel={t("add_items_to", place.name)} style={styles.addItem}>
                          <Text style={styles.addItemLabel}>{t("plus_add_items")}</Text>
                        </Pressable>
                      </Link>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </View>
      {coverPlace && (
        <FolderCoverSheet
          root
          folderId={coverPlace.id}
          coverPath={coverPlace.coverPath}
          onClose={() => setCoverId(undefined)}
          onSaved={(coverPath) => {
            setPlaces((previous) => previous?.map((place) =>
              place.id === coverPlace.id ? { ...place, coverPath } : place) ?? previous);
            setCoverId(undefined);
          }}
        />
      )}
    </>
  );
}

function ShortcutFace({ label, icon, pressed }: { label: string; icon: ReactNode; pressed: boolean }) {
  return (
    <View style={[styles.shortcutFace, pressed && styles.shortcutPressed]}>
      <View style={styles.shortcutIconSlot} accessible={false} importantForAccessibility="no-hide-descendants">
        {icon}
      </View>
      <Text style={styles.shortcutLabel}>{label}</Text>
    </View>
  );
}

function RecentPreviews({ items }: { items: Awaited<ReturnType<typeof listRecentItemsByLocation>> }) {
  const { t } = useAppLanguage();
  if (items.length === 0) return null;
  const extra = items[0].itemCount - items.length;
  return (
    <View style={styles.recent}>
      <Text accessibilityRole="header" style={styles.recentHeading}>{t("recently_added")}</Text>
      <View style={styles.previews}>
        {items.map((item, index) => (
          <View key={item.id} style={styles.previewSlot}>
            <Link href={{ pathname: '/item/[id]', params: { id: item.id } }} asChild>
              <Pressable accessibilityRole="link" accessibilityLabel={item.name} style={styles.previewItem}>
                <View style={styles.previewMedia}>
                  {item.photoPath ? (
                    <Image source={{ uri: itemPhotoUri(item.photoPath) }} resizeMode="cover" style={styles.previewPhoto} />
                  ) : (
                    <ParcelMark />
                  )}
                  {extra > 0 && index === items.length - 1 && (
                    <View style={styles.extraPreview}>
                      <Text numberOfLines={1} style={styles.extraLabel}>+{extra}</Text>
                    </View>
                  )}
                </View>
                <Text numberOfLines={1} style={styles.previewName}>{item.name}</Text>
              </Pressable>
            </Link>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shortcuts: { gap: 8, marginTop: 14 },
  shortcutRow: { flexDirection: 'row', gap: 8 },
  shortcutCell: { flexBasis: 0, flexGrow: 1, minWidth: 0 },
  shortcutFace: {
    flex: 1, borderRadius: 16, borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 4, padding: 8,
  },
  shortcutPressed: { backgroundColor: colors.primarySoft, borderColor: '#EBD9A8' },
  shortcutIconSlot: { width: 36, height: 30, alignItems: 'center', justifyContent: 'center' },
  shortcutClock: {
    width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: '#817E77',
  },
  shortcutClockHands: {
    position: 'absolute', left: 10, top: 4, width: 6, height: 8,
    borderLeftWidth: 1.5, borderBottomWidth: 1.5, borderColor: '#817E77',
  },
  shortcutStar: { color: '#817E77', fontSize: 29, lineHeight: 30, includeFontPadding: false },
  shortcutPlus: {
    position: 'absolute', right: 0, bottom: 0, width: 15, height: 15, borderRadius: 8,
    backgroundColor: colors.primary, color: colors.text, textAlign: 'center', fontSize: 11, lineHeight: 15, fontWeight: '700',
  },
  shortcutFolder: { width: 30, height: 25 },
  shortcutFolderTab: {
    position: 'absolute', top: 1, left: 0, width: 12, height: 9, borderRadius: 3,
    borderWidth: 1.5, borderColor: '#817E77',
  },
  shortcutFolderBody: {
    position: 'absolute', top: 6, left: 0, right: 0, bottom: 0, borderRadius: 3,
    borderWidth: 1.5, borderColor: '#817E77', backgroundColor: colors.surface,
  },
  shortcutLabel: { color: colors.text, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  screen: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  content: {
    paddingHorizontal: 23,
    paddingTop: 14,
    paddingBottom: 32,
  },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, marginBottom: 16 },
  wordmarkTitle: { flexShrink: 1 },
  settingsButton: { marginLeft: 'auto', width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  settingsButtonPressed: { backgroundColor: colors.primarySoft },
  settingsIcon: { color: colors.text, fontSize: 25, lineHeight: 30 },
  heading: { color: '#242422', fontSize: 24, fontWeight: '800', letterSpacing: -0.6 },
  logo: { width: 34, height: 36 },
  askEntry: { backgroundColor: colors.surface, borderRadius: 19, borderWidth: 1, borderColor: colors.border },
  askLayout: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingVertical: 8 },
  askIllustration: { width: 44, height: 44, borderRadius: 22, overflow: 'hidden', backgroundColor: colors.primary },
  momImage: { width: '100%', height: '100%' },
  askCopy: { flex: 1, minWidth: 0, gap: 2 },
  askMessage: { color: colors.text, fontSize: 15, fontWeight: '800', letterSpacing: -0.3 },
  askSupport: { color: colors.muted, fontSize: 13, letterSpacing: -0.2 },
  askButton: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  askArrow: { color: colors.text, fontSize: 16 },
  places: {
    marginTop: 24,
    gap: 12,
  },
  placeList: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#E0DFDB' },
  placeRow: {
    gap: 16,
    paddingVertical: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#E0DFDB',
  },
  placeHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  placeMain: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  placeCover: {
    width: 64, height: 64, flexShrink: 0, borderRadius: 16, backgroundColor: colors.primarySoft,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  coverImage: { width: '100%', height: '100%' },
  coverBadge: {
    position: 'absolute', right: 3, bottom: 3, width: 18, height: 18, borderRadius: 9,
    backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  coverChangeIcon: { color: colors.text, fontSize: 12, lineHeight: 15, includeFontPadding: false, fontWeight: '700' },
  placeDetails: { flex: 1, minWidth: 0, gap: 3 },
  placeNameRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  placeCount: { color: '#62605C', fontSize: 13 },
  placeSpaces: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  spacePin: {
    width: 9, height: 9, borderWidth: 1.3, borderColor: colors.muted,
    borderRadius: 5, borderBottomRightRadius: 1, transform: [{ rotate: '45deg' }],
  },
  spaceNames: { flexShrink: 1, color: colors.muted, fontSize: 13 },
  editPlace: { minWidth: 44, minHeight: 44, marginVertical: -7, justifyContent: 'center', alignItems: 'center' },
  editIcon: { color: colors.muted, fontSize: 15 },
  placeEditor: { flex: 1, minWidth: 0 },
  placeName: {
    flexShrink: 1, color: colors.text, fontSize: 20, fontWeight: '800',
  },
  placeArrow: { color: '#242422', fontSize: 25 },
  arrowButton: { marginLeft: 'auto', marginVertical: -7, width: 44, flexShrink: 0, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  recent: { gap: 8 },
  recentHeading: { color: colors.text, fontSize: 14, fontWeight: '700' },
  previews: { flexDirection: 'row', marginHorizontal: -4 },
  previewSlot: { width: '33.333%', minWidth: 0, paddingHorizontal: 4 },
  previewItem: { borderRadius: 12, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', backgroundColor: colors.surface },
  previewMedia: { aspectRatio: 1.25, backgroundColor: '#F4F2EE', justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  previewPhoto: { width: '100%', height: '100%' },
  previewName: { textAlign: 'center', color: colors.text, fontSize: 13, fontWeight: '600', paddingHorizontal: 6, paddingVertical: 7 },
  extraPreview: { position: 'absolute', right: 2, bottom: 2, maxWidth: '95%', paddingHorizontal: 3, borderRadius: 5, backgroundColor: '#35483E' },
  extraLabel: { color: colors.surface, fontSize: 10, fontWeight: '700' },
  emptyPlace: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#F7F6F3' },
  emptyText: { flexShrink: 1, color: colors.muted, fontSize: 13 },
  addItem: { minHeight: 44, minWidth: 44, flexShrink: 1, justifyContent: 'center' },
  addItemLabel: { color: colors.text, fontSize: 13, fontWeight: '700' },
  sectionTitle: {
    color: '#242422',
    fontSize: 20,
    fontWeight: '800',
  },
  link: {
    color: '#2D6654',
    fontSize: 14,
    fontWeight: '700',
    paddingVertical: 14,
  },
  addLabel: { color: '#2D6654', fontSize: 14, fontWeight: '700' },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 10 },
});
