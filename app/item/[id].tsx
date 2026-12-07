import { useAppLanguage } from "../../src/AppLanguage";
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { deleteItem, getItemDetails, renameItem, setItemFavorite } from '../../src/db/items';
import DeleteConfirmation from '../../src/DeleteConfirmation';
import EditableName from '../../src/EditableName';
import ItemDates from '../../src/ItemDates';
import ItemLocation from '../../src/ItemLocation';
import ItemNote from '../../src/ItemNote';
import ItemPhoto from '../../src/ItemPhoto';
import ItemScreenScroll from '../../src/ItemScreenScroll';
import { colors, screenStyles } from '../../src/theme';

export default function ItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ItemDetails key={id} id={id} />;
}

function ItemDetails({ id }: { id: string }) {
  const { t } = useAppLanguage();
  const [item, setItem] = useState<Awaited<ReturnType<typeof getItemDetails>>>();
  const [loadError, setLoadError] = useState(false);
  const [savingFavorite, setSavingFavorite] = useState(false);
  const [favoriteError, setFavoriteError] = useState(false);
  const [addingPhoto, setAddingPhoto] = useState(false);
  const [hasDraftPhoto, setHasDraftPhoto] = useState(false);
  const [photoPage, setPhotoPage] = useState(0);
  const [galleryWidth, setGalleryWidth] = useState<number>();
  const gallery = useRef<ComponentRef<typeof ScrollView>>(null);
  const gallerySize = useRef({ width: 0, count: 0 });
  const scrollToAddPage = useRef(false);
  const { width } = useWindowDimensions();
  const pageWidth = galleryWidth ?? Math.max(1, width - 2 * screenStyles.content.padding);
  const extraPhotos = item?.extraPhotoPaths ?? [];
  const photoCount = item?.photoPath ? 1 + extraPhotos.length : 0;
  const galleryCount = photoCount + Number(addingPhoto && photoCount > 0);
  const activePhoto = Math.max(0, Math.min(photoPage, galleryCount - 1));
  const favoritePending = useRef(false);
  const favorite = item?.isFavorite === 1;
  const router = useRouter();
  const navigation = useNavigation();

  useFocusEffect(useCallback(() => {
    let active = true;
    getItemDetails(id).then(
      (details) => {
        if (!active) return;
        setItem(details);
        setLoadError(false);
      },
      () => { if (active) setLoadError(true); },
    );
    return () => { active = false; };
  }, [id]));

  useEffect(() => {
    if (gallerySize.current.width === pageWidth && gallerySize.current.count === galleryCount) return;
    gallerySize.current = { width: pageWidth, count: galleryCount };
    if (photoPage !== activePhoto) setPhotoPage(activePhoto);
    if (!scrollToAddPage.current) gallery.current?.scrollTo({ x: activePhoto * pageWidth, animated: false });
  }, [activePhoto, galleryCount, photoPage, pageWidth]);

  function showPhoto(index: number) {
    scrollToAddPage.current = false;
    selectPhotoPage(index);
    gallery.current?.scrollTo({ x: index * pageWidth, animated: true });
  }

  function selectPhotoPage(index: number) {
    setPhotoPage(index);
    if (addingPhoto && !hasDraftPhoto && index < photoCount) setAddingPhoto(false);
  }

  function closePhotoForm() {
    scrollToAddPage.current = false;
    setPhotoPage((page) => Math.min(page, photoCount - 1));
    setAddingPhoto(false);
    setHasDraftPhoto(false);
  }

  function togglePhotoForm() {
    if (addingPhoto) {
      if (activePhoto < photoCount) showPhoto(photoCount);
      else closePhotoForm();
    } else {
      scrollToAddPage.current = true;
      setPhotoPage(photoCount);
      setAddingPhoto(true);
    }
  }

  type Details = NonNullable<Awaited<ReturnType<typeof getItemDetails>>>;
  function updateItem(changes: Partial<Details> | ((previous: Details) => Partial<Details>)) {
    const updatedAt = new Date().toISOString();
    setItem((previous) => previous
      ? { ...previous, ...(typeof changes === 'function' ? changes(previous) : changes), updatedAt }
      : previous);
  }

  async function toggleFavorite() {
    if (!item || favoritePending.current) return;
    favoritePending.current = true;
    setSavingFavorite(true);
    setFavoriteError(false);
    try {
      await setItemFavorite(item.id, !favorite);
      setItem((previous) => previous ? { ...previous, isFavorite: favorite ? 0 : 1 } : previous);
    } catch {
      setFavoriteError(true);
    } finally {
      favoritePending.current = false;
      setSavingFavorite(false);
    }
  }

  return (
    <ItemScreenScroll>
      {loadError ? (
        <Text accessibilityRole="alert" style={screenStyles.body}>{t("couldnt_load_the_item")}</Text>
      ) : item === undefined ? (
        <ActivityIndicator accessibilityLabel={t("loading_item")} />
      ) : item === null ? (
        <Text style={screenStyles.body}>{t("couldnt_find_the_item")}</Text>
      ) : (
        <>
          <View style={styles.titleRow}>
            <View style={styles.nameField}>
              <EditableName
                id={item.id}
                name={item.name}
                inputLabel={t("new_item_name")}
                persistName={renameItem}
                onSaved={(name) => updateItem({ name })}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={favorite ? t("remove_from_favorites") : t("add_to_favorites")}
              accessibilityState={{ selected: favorite, busy: savingFavorite }}
              disabled={savingFavorite}
              onPress={toggleFavorite}
              style={[styles.favoriteButton, favorite && styles.favoriteSelected]}
            >
              <Text style={styles.favoriteIcon}>{favorite ? '★' : '☆'}</Text>
            </Pressable>
          </View>
          {favoriteError && <Text accessibilityRole="alert" style={screenStyles.body}>{t("couldnt_update_favorites_try_again")}</Text>}
          <View style={styles.photoSection}>
            <Text accessibilityRole="header" style={screenStyles.sectionHeading}>{t("photos_2")}</Text>
            {item.photoPath ? (
              <View style={styles.gallery} onLayout={({ nativeEvent }) => setGalleryWidth(nativeEvent.layout.width)}>
                <ScrollView ref={gallery} testID="item-photo-gallery" horizontal pagingEnabled scrollEnabled={galleryCount > 1}
                  showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="never"
                  onContentSizeChange={(contentWidth) => {
                    if (!scrollToAddPage.current || contentWidth < pageWidth * galleryCount - 1) return;
                    scrollToAddPage.current = false;
                    gallery.current?.scrollTo({ x: photoCount * pageWidth, animated: true });
                  }}
                  onMomentumScrollEnd={({ nativeEvent }) => {
                    selectPhotoPage(Math.max(0, Math.min(galleryCount - 1, Math.round(nativeEvent.contentOffset.x / pageWidth))));
                  }}>
                  {[item.photoPath, ...extraPhotos].map((path, index) => (
                    <View key={path} style={{ width: pageWidth }} accessibilityElementsHidden={index !== activePhoto}
                      importantForAccessibility={index === activePhoto ? 'auto' : 'no-hide-descendants'}>
                      <ItemPhoto itemId={item.id} itemName={index ? t("additional_photo", item.name, index) : item.name}
                        previousPath={path} extra={index > 0}
                        onSaved={(nextPath) => updateItem((previous) => index === 0 ? {
                          photoPath: nextPath, extraPhotoPaths: previous.extraPhotoPaths?.filter((extraPath) => extraPath !== nextPath),
                        } : {
                          extraPhotoPaths: previous.extraPhotoPaths?.flatMap((currentPath) =>
                            currentPath === path ? (nextPath ? [nextPath] : []) : [currentPath]),
                        })} />
                    </View>
                  ))}
                  {addingPhoto && (
                    <View testID="gallery-add-photo" style={{ width: pageWidth }} accessibilityElementsHidden={activePhoto !== photoCount}
                      importantForAccessibility={activePhoto === photoCount ? 'auto' : 'no-hide-descendants'}>
                      <ItemPhoto itemId={item.id} itemName={item.name} previousPath={null} extra fillEmptyPage
                        onPhotoSelected={() => setHasDraftPhoto(true)} onCancelPreview={closePhotoForm} onSaved={(path) => {
                        if (!path) return;
                        scrollToAddPage.current = false;
                        updateItem((previous) => ({ extraPhotoPaths: [...(previous.extraPhotoPaths ?? []), path] }));
                        setAddingPhoto(false);
                        setHasDraftPhoto(false);
                      }} />
                    </View>
                  )}
                </ScrollView>
                <Pressable accessibilityRole="button"
                  accessibilityLabel={addingPhoto && activePhoto === photoCount ? t("cancel_adding_photos") : undefined}
                  accessibilityState={{ expanded: addingPhoto && activePhoto === photoCount }}
                  onPress={togglePhotoForm} style={styles.morePhotos}>
                  <Text style={styles.morePhotosLabel}>
                    {addingPhoto ? (activePhoto === photoCount ? t("cancel_adding_photos") : t("continue_adding_photos")) : t("plus_add_photos")}
                  </Text>
                </Pressable>
                {galleryCount > 1 && (
                  <View style={styles.galleryControls}>
                    <Pressable accessibilityRole="button" accessibilityLabel={t("previous_photo")} disabled={activePhoto === 0}
                      onPress={() => showPhoto(activePhoto - 1)} style={styles.galleryArrow}>
                      <Text style={[styles.galleryArrowLabel, activePhoto === 0 && styles.disabledArrow]}>‹</Text>
                    </Pressable>
                    <Text accessibilityLiveRegion="polite" style={styles.galleryCount}>
                      {activePhoto === photoCount ? t("new_photo") : `${activePhoto + 1} / ${photoCount}`}
                    </Text>
                    <Pressable accessibilityRole="button" accessibilityLabel={t("next_photo")} disabled={activePhoto === galleryCount - 1}
                      onPress={() => showPhoto(activePhoto + 1)} style={styles.galleryArrow}>
                      <Text style={[styles.galleryArrowLabel, activePhoto === galleryCount - 1 && styles.disabledArrow]}>›</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            ) : (
              <ItemPhoto itemId={item.id} itemName={item.name} previousPath={null}
                onSaved={(photoPath) => updateItem({ photoPath })} />
            )}
          </View>
          <ItemLocation itemId={item.id} folderId={item.folderId} path={item.path} onMoved={(folder, path) => {
            updateItem({ folderId: folder.id, path });
          }} />
          <ItemNote itemId={item.id} note={item.note} onSaved={(note) => updateItem({ note })} />
          <ItemDates createdAt={item.createdAt} updatedAt={item.updatedAt} />
          <DeleteItem itemId={item.id} itemName={item.name} onDeleted={() => {
            setItem(null);
            if (!navigation.isFocused()) return;
            const root = item.path[0];
            if (router.canGoBack()) router.back();
            else router.replace({ pathname: '/storage', params: root ? { locationId: root.id } : {} });
          }} />
        </>
      )}
    </ItemScreenScroll>
  );
}

function DeleteItem({ itemId, itemName, onDeleted }: {
  itemId: string;
  itemName: string;
  onDeleted: () => void;
}) {
  const { t } = useAppLanguage();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const pending = useRef(false);

  async function confirm() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(false);
    try {
      await deleteItem(itemId);
    } catch {
      setError(true);
      setBusy(false);
      pending.current = false;
      return;
    }
    onDeleted();
  }

  function cancel() {
    if (pending.current) return;
    setConfirming(false);
    setError(false);
  }

  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => {
        Keyboard.dismiss();
        setConfirming(true);
      }} style={styles.deleteAction}>
        <Text style={styles.deleteLabel}>{t("delete_item")}</Text>
      </Pressable>
      <DeleteConfirmation
        visible={confirming}
        title={t("delete", itemName)}
        message={t("attached_photos_will_also_be_deleted")}
        confirmLabel={t("confirm_item_deletion")}
        busy={busy}
        error={error ? t("couldnt_delete_the_item_try_again") : undefined}
        onCancel={cancel}
        onConfirm={confirm}
      />
    </>
  );
}

const styles = StyleSheet.create({
  photoSection: { gap: 8 },
  gallery: { gap: 4 },
  galleryControls: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  galleryArrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  galleryArrowLabel: { color: colors.text, fontSize: 24 },
  disabledArrow: { opacity: 0.25 },
  galleryCount: { color: colors.muted, fontSize: 14, fontVariant: ['tabular-nums'] },
  morePhotos: { minHeight: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft, borderRadius: 12 },
  morePhotosLabel: { color: colors.text, fontWeight: '700' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nameField: { flex: 1, minWidth: 0 },
  favoriteButton: {
    width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  favoriteSelected: { backgroundColor: colors.primary },
  favoriteIcon: { color: colors.text, fontSize: 23 },
  deleteAction: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  deleteLabel: { color: colors.accent, fontSize: 14, fontWeight: '700' },
});
