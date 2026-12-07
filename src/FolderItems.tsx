import { useAppLanguage } from "./AppLanguage";
import { Link, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Button, Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { TabIcon } from './BottomNavigation';
import { listItems } from './db/items';
import { CollectionAddButton, CollectionSortControl, CollectionViewToggle, sortCollection, type CollectionSort } from './FolderCollectionControls';
import { itemPhotoUri } from './itemPhotoFiles';
import ParcelMark from './ParcelMark';
import { colors, screenStyles } from './theme';

const viewOptions = [{ value: 'grid', label: "cards" }, { value: 'list', label: "list" }] as const;
const cardsPerPage = 4;
const cardColumnGap = 10;
const cardRowGap = 12;
const cardBorder = 1;
const cardAspectRatio = 4 / 3;
const listBorder = StyleSheet.hairlineWidth;
const itemLineHeight = 22;

export default function FolderItems({ folderId, locationName }: { folderId: string; locationName: string }) {
  const { t, language } = useAppLanguage();
  const router = useRouter();
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [sort, setSort] = useState<CollectionSort>('newest');
  const [items, setItems] = useState<Awaited<ReturnType<typeof listItems>>>();
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const sortedItems = useMemo(() => items && sortCollection(items, sort, language), [items, sort, language]);

  useFocusEffect(useCallback(() => {
    let active = true;
    listItems(folderId).then(
      (rows) => {
        if (active) {
          setItems(rows);
          setLoadError(false);
        }
      },
      () => { if (active) setLoadError(true); },
    );
    return () => { active = false; };
  }, [folderId, attempt]));

  return (
    <>
      <View style={styles.sectionHeader}>
        <Text accessibilityRole="header" style={screenStyles.sectionHeading}>{t("items_in", locationName)}</Text>
        {!loadError && !!items?.length && (
          <View style={styles.sectionControls}>
            <CollectionViewToggle options={viewOptions} value={view} onChange={setView} />
            {items.length > 1 && <CollectionSortControl title={t("sort_items")} value={sort} onChange={setSort} />}
          </View>
        )}
      </View>
      {loadError ? (
        <>
          <Text accessibilityRole="alert">{t("couldnt_load_items")}</Text>
          <Button title={t("reload_items")} onPress={() => {
            setLoadError(false);
            setAttempt((previous) => previous + 1);
          }} />
        </>
      ) : !items ? (
        <ActivityIndicator accessibilityLabel={t("loading_items")} />
      ) : (
        <>
          {items.length === 0 ? (
            <View style={styles.empty}>
              <View style={styles.emptyIcon}>
                <TabIcon path="/storage" color={colors.text} />
              </View>
              <Text style={[screenStyles.body, styles.emptyMessage]}>{t("no_items_yet_in", locationName)}</Text>
            </View>
          ) : (
            <ItemCollection key={`${sort}-${view}`} items={sortedItems ?? items} isList={view === 'list'} />
          )}
          <CollectionAddButton label={t("add_items")}
            onPress={() => router.push({ pathname: '/item/new', params: { folderId } })}
          />
        </>
      )}
    </>
  );
}

function ItemCollection({ items, isList }: {
  items: Awaited<ReturnType<typeof listItems>>;
  isList: boolean;
}) {
  const { t, language } = useAppLanguage();
  const { width, fontScale } = useWindowDimensions();
  const [layoutWidth, setLayoutWidth] = useState<number>();
  const [scrollOffset, setScrollOffset] = useState(0);
  const pageWidth = layoutWidth ?? Math.max(1, width - 48);
  const minListRowHeight = Math.max(50, Math.ceil(itemLineHeight * fontScale) + 14 + listBorder);
  const cardCaptionHeight = Math.max(42, Math.ceil(itemLineHeight * fontScale) + 12);
  const cardMediaWidth = Math.max(0, (pageWidth - cardColumnGap) / 2 - 2 * cardBorder);
  const cardPageHeight = 2 * (cardMediaWidth / cardAspectRatio + cardCaptionHeight + 2 * cardBorder) + cardRowGap;
  const listContentHeight = cardPageHeight - 2 * listBorder;
  const itemsPerPage = isList ? Math.max(1, Math.floor(listContentHeight / minListRowHeight)) : cardsPerPage;
  const listRowHeight = Math.max(minListRowHeight, listContentHeight / itemsPerPage);

  function renderItem(item: typeof items[number], separated = false) {
    const mediaStyle = isList ? styles.listMedia : styles.cardMedia;
    const media = item.photoPath ? (
      <Image
        accessibilityLabel={t("photo_of", item.name)}
        accessible
        source={{ uri: itemPhotoUri(item.photoPath) }}
        resizeMode="cover"
        style={mediaStyle}
      />
    ) : (
      <View style={[mediaStyle, styles.cardPlaceholder]} accessible={false}>
        <ParcelMark small={isList} />
      </View>
    );

    return (
      <Link key={item.id} href={{ pathname: '/item/[id]', params: { id: item.id } }} asChild>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={item.name}
          style={({ pressed }) => pressed && styles.cardPressed}
        >
          {isList ? (
            <View style={[styles.listRow, { height: listRowHeight }, separated && styles.listDivider]}>
              {media}
              <Text numberOfLines={1} style={styles.cardName}>{item.name}</Text>
              <Text accessible={false} style={styles.cardChevron}>›</Text>
            </View>
          ) : (
            <View style={styles.itemCard}>
              {media}
              <View style={[styles.cardCaption, { height: cardCaptionHeight }]}>
                <Text numberOfLines={1} style={styles.cardName}>{item.name}</Text>
                <Text style={styles.cardChevron}>›</Text>
              </View>
            </View>
          )}
        </Pressable>
      </Link>
    );
  }

  function renderCardRows(pageItems: typeof items) {
    return Array.from({ length: Math.ceil(pageItems.length / 2) }, (_, index) => {
      const row = pageItems.slice(index * 2, index * 2 + 2);
      return (
        <View key={row[0].id} style={styles.cardRow} testID="item-card-row">
          {row.map((item) => (
            <View key={item.id} style={[styles.cardColumn, row.length === 1 && styles.singleCardColumn]}>
              {renderItem(item)}
            </View>
          ))}
        </View>
      );
    });
  }

  function renderPage(pageItems: typeof items) {
    return isList
      ? <View style={styles.itemList}>{pageItems.map((item, index) => renderItem(item, index > 0))}</View>
      : <View style={styles.itemGrid}>{renderCardRows(pageItems)}</View>;
  }

  const pageCount = Math.ceil(items.length / itemsPerPage);
  const thumbWidth = Math.min(pageWidth, Math.max(24, pageWidth / pageCount));
  const progress = pageCount > 1 ? Math.max(0, Math.min(1, scrollOffset / (pageWidth * (pageCount - 1)))) : 0;
  return (
    <View testID="item-collection" onLayout={(event) => setLayoutWidth(event.nativeEvent.layout.width)} style={styles.cardPages}>
      {pageCount <= 1 ? renderPage(items) : <>
        <ScrollView horizontal pagingEnabled keyboardShouldPersistTaps="never" showsHorizontalScrollIndicator={false}
          onScroll={(event) => setScrollOffset(event.nativeEvent.contentOffset.x)} scrollEventThrottle={32}>
          {Array.from({ length: pageCount }, (_, page) => {
            const start = page * itemsPerPage;
            return (
              <View key={page} testID="item-collection-page" style={{ width: pageWidth, minHeight: isList ? cardPageHeight : undefined }}>
                {renderPage(items.slice(start, start + itemsPerPage))}
              </View>
            );
          })}
        </ScrollView>
        <View testID="item-card-scroll-indicator" accessible={false} importantForAccessibility="no-hide-descendants" style={styles.pageTrack}>
          <View style={[styles.pageThumb, { width: thumbWidth, left: (pageWidth - thumbWidth) * progress }]} />
        </View>
      </>}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionControls: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginLeft: 'auto' },
  empty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  emptyIcon: {
    width: 38, height: 38, alignItems: 'center', justifyContent: 'center',
    borderRadius: 10, backgroundColor: colors.primarySoft,
  },
  emptyMessage: { flex: 1 },
  itemGrid: { gap: cardRowGap },
  cardRow: { flexDirection: 'row', gap: cardColumnGap },
  cardColumn: { flex: 1, minWidth: 0 },
  singleCardColumn: { maxWidth: '48%' },
  cardPages: { gap: 6 },
  pageTrack: { height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' },
  pageThumb: { position: 'absolute', height: 4, borderRadius: 2, backgroundColor: colors.muted },
  itemList: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: listBorder,
    borderRadius: 14,
    overflow: 'hidden',
  },
  itemCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: cardBorder,
    borderRadius: 14,
    overflow: 'hidden',
  },
  cardPressed: { opacity: 0.78 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 7 },
  listDivider: { borderTopWidth: listBorder, borderTopColor: colors.border },
  cardMedia: { width: '100%', aspectRatio: cardAspectRatio, backgroundColor: colors.primarySoft },
  listMedia: { width: 32, height: 32, borderRadius: 8, backgroundColor: colors.primarySoft },
  cardPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  cardCaption: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6 },
  cardName: { color: colors.text, flex: 1, fontSize: 15, lineHeight: itemLineHeight, fontWeight: '700' },
  cardChevron: { color: colors.muted, fontSize: 18, lineHeight: itemLineHeight },
});
