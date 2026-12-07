import { useAppLanguage } from "./AppLanguage";
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { attachItemPhoto, removeItemPhoto, replaceItemPhoto } from './db/items';
import DeleteConfirmation from './DeleteConfirmation';
import { itemPhotoUri, readPhotoMarks, savePhotoMarks, type PhotoStroke, type SelectedPhoto } from './itemPhotoFiles';
import { photoPickerMessage, pickItemPhoto } from './pickItemPhoto';
import PhotoMarkup, { fitPhoto, PhotoInk } from './PhotoMarkup';
import { colors, screenStyles } from './theme';

type PhotoProps = {
  itemId: string;
  itemName: string;
  previousPath: string | null;
  extra?: boolean;
  fillEmptyPage?: boolean;
  onPhotoSelected?: () => void;
  onCancelPreview?: () => void;
  onSaved: (path: string | null) => void;
} | {
  photo?: SelectedPhoto;
  title?: string;
  onChange: (photo?: SelectedPhoto) => void;
  onPickingChange: (picking: boolean) => void;
  disabled: boolean;
};
type PhotoSource = 'camera' | 'album';

export default function ItemPhoto(props: PhotoProps) {
  const { t } = useAppLanguage();
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  const [sheetOffset] = useState(() => new Animated.Value(windowHeight));
  const sheetHeight = useRef(0);
  const [preview, setPreview] = useState<SelectedPhoto>();
  const [viewingPhoto, setViewingPhoto] = useState(false);
  const [viewerHeight, setViewerHeight] = useState(0);
  const [photoFrame, setPhotoFrame] = useState({ width: 0, height: 0 });
  const [marking, setMarking] = useState(false);
  const [savedMarks, setSavedMarks] = useState<{ path: string; marks: PhotoStroke[] }>();
  const [draftMarks, setDraftMarks] = useState<PhotoStroke[]>();
  const [loadedPhoto, setLoadedPhoto] = useState<{ uri: string; ratio: number }>();
  const [showSources, setShowSources] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [failedUri, setFailedUri] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const pending = useRef(false);
  const replacementSource = useRef<PhotoSource | undefined>(undefined);
  const detail = 'itemId' in props ? props : undefined;
  const draft = 'onChange' in props ? props : undefined;
  const photo = detail ? preview : draft?.photo;
  const setPhoto = draft?.onChange ?? setPreview;
  const previousPath = detail?.previousPath;
  const disabled = busy || draft?.disabled;
  const existingUri = previousPath ? itemPhotoUri(previousPath) : undefined;
  const displayedUri = photo?.uri ?? existingUri;
  const existingMarks = savedMarks?.path === previousPath ? savedMarks?.marks ?? [] : [];
  const displayedMarks = photo ? photo.marks ?? [] : draftMarks ?? existingMarks;
  const showingPreview = Boolean(photo || draftMarks);
  const displayedRatio = loadedPhoto?.uri === displayedUri ? loadedPhoto?.ratio : undefined;
  const photoRatio = displayedRatio ?? 1;
  const viewerMaxHeight = windowHeight * 0.72;
  const viewerWidth = Math.min(520, windowWidth - 40, Math.max(144, viewerMaxHeight * photoRatio));
  const frameHeight = Math.min(viewerMaxHeight, Math.max(96, viewerWidth / photoRatio));

  useEffect(() => {
    if (!previousPath) return;
    let active = true;
    readPhotoMarks(previousPath).then(
      (marks) => { if (active) setSavedMarks({ path: previousPath, marks }); },
      () => { if (active) setSavedMarks({ path: previousPath, marks: [] }); },
    );
    return () => { active = false; };
  }, [previousPath]);

  async function runPhotoAction(action: () => Promise<void>, errorMessage?: string) {
    if (pending.current || draft?.disabled) return;
    pending.current = true;
    setBusy(true);
    draft?.onPickingChange(true);
    setError(undefined);
    try {
      await action();
    } catch (failure) {
      setError(errorMessage ?? photoPickerMessage(failure, t));
    } finally {
      pending.current = false;
      setBusy(false);
      draft?.onPickingChange(false);
    }
  }

  function choose(source: PhotoSource) {
    return runPhotoAction(async () => {
      const selected = await pickItemPhoto(source);
      if (!selected) return;
      setPhoto(selected);
      setDraftMarks(undefined);
      detail?.onPhotoSelected?.();
    });
  }

  function selectReplacement(source: PhotoSource) {
    if (replacementSource.current || pending.current) return;
    setShowSources(false);
    if (Platform.OS === 'ios') {
      // Present the picker once the sheet's native dismissal finishes.
      replacementSource.current = source;
    } else {
      return choose(source);
    }
  }

  function openSelectedSource() {
    const source = replacementSource.current;
    replacementSource.current = undefined;
    if (source) return choose(source);
  }

  function animateSheetIn() {
    sheetOffset.setValue(sheetHeight.current || windowHeight);
    Animated.timing(sheetOffset, {
      toValue: 0,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }

  function cancelDelete() {
    if (pending.current) return;
    setConfirmDelete(false);
    setError(undefined);
  }

  function deletePhoto() {
    if (!detail || !previousPath) return;
    return runPhotoAction(async () => {
      const promoted = detail.extra
        ? await removeItemPhoto(detail.itemId, previousPath, 'extra')
        : await removeItemPhoto(detail.itemId, previousPath);
      setConfirmDelete(false);
      detail.onSaved(promoted ?? null);
    }, t("couldnt_delete_the_photo_try_again"));
  }

  const photoImage = displayedUri && (
    displayedUri === failedUri ? (
      <View style={styles.placeholder}>
        <Text style={screenStyles.body}>{t("couldnt_load_the_photo")}</Text>
      </View>
    ) : (
      <View style={styles.photo} onLayout={({ nativeEvent }) => setPhotoFrame(nativeEvent.layout)}>
        <Image
        key={displayedUri}
        accessible
        accessibilityLabel={photo ? t("selected_photo") : t("photo_of", detail?.itemName)}
        source={{ uri: displayedUri }}
        style={StyleSheet.absoluteFill}
        resizeMode="contain"
        onLoad={({ nativeEvent: { source } }) => {
          if (source.width > 0 && source.height > 0) setLoadedPhoto({ uri: displayedUri, ratio: source.width / source.height });
        }}
        onError={() => setFailedUri(displayedUri)}
        />
        {displayedRatio && displayedMarks.length > 0 && <PhotoInk strokes={displayedMarks} {...fitPhoto(photoFrame, displayedRatio)} />}
      </View>
    )
  );

  const canViewPhoto = Boolean(displayedUri && displayedUri !== failedUri);
  const viewerMarksSize = fitPhoto({ width: Math.max(0, viewerWidth - 8), height: viewerHeight }, photoRatio);
  const changePhotoButton = (
    <Pressable accessibilityRole="button" accessibilityLabel={t("change_photo")} disabled={disabled} onPress={() => {
      if (replacementSource.current) return;
      setError(undefined);
      sheetOffset.setValue(windowHeight);
      setShowSources(true);
    }} style={({ pressed }) => [styles.photoButton, styles.replacePhoto, (pressed || disabled) && styles.dimmed]}>
      <Text accessible={false} style={styles.replaceIcon}>↻</Text>
      <Text style={styles.choiceLabel}>{t("change_photo")}</Text>
    </Pressable>
  );

  function finishMarkup(marks: PhotoStroke[]) {
    if (photo) {
      setPhoto({ ...photo, marks });
    } else setDraftMarks(marks);
    setMarking(false);
  }
  return (
    <View style={[styles.photoPanel, detail?.fillEmptyPage && !displayedUri && styles.emptyPage]}>
      {draft?.title && <Text accessibilityRole="header" style={screenStyles.sectionHeading}>{draft.title}</Text>}
      {displayedUri && marking && (
        <PhotoMarkup uri={displayedUri} initial={displayedMarks} onDone={finishMarkup}
          onCancel={() => { setMarking(false); setError(undefined); }} />
      )}
      {displayedUri && <View>
        {canViewPhoto ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t("view_larger_photo")} onPress={() => setViewingPhoto(true)}>
            {photoImage}
            <View importantForAccessibility="no-hide-descendants" style={styles.expandBadge}>
              <Text style={styles.expandIcon}>⤢</Text>
            </View>
          </Pressable>
        ) : photoImage}
        {canViewPhoto && (
          <Pressable accessibilityRole="button" accessibilityLabel={t("draw")} accessibilityHint={t("use_your_finger_to_mark_up_the")}
            disabled={disabled || (!showingPreview && savedMarks?.path !== previousPath)}
            onPress={() => { setError(undefined); setMarking(true); }} style={styles.drawBadge}>
            <Text accessible={false} style={styles.drawGlyph}>✎</Text>
            <Text style={styles.choiceLabel}>{t("draw")}</Text>
          </Pressable>
        )}
      </View>}
      {displayedUri && viewingPhoto && (
        <Modal visible={viewingPhoto} transparent animationType="fade" onRequestClose={() => setViewingPhoto(false)}>
          <SafeAreaView style={styles.viewerOverlay}>
            <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={() => setViewingPhoto(false)} />
            <View style={[styles.viewer, { width: viewerWidth, height: frameHeight }]} accessibilityViewIsModal>
              <Pressable accessibilityRole="button" accessibilityLabel={t("close_enlarged_photo")} onPress={() => setViewingPhoto(false)} style={styles.viewerClose}>
                <Text style={styles.viewerCloseIcon}>×</Text>
              </Pressable>
              {Platform.OS === 'ios' ? (
                <ScrollView
                  style={styles.viewerPhoto}
                  onLayout={({ nativeEvent: { layout } }) => setViewerHeight(layout.height)}
                  minimumZoomScale={1}
                  maximumZoomScale={4}
                  showsHorizontalScrollIndicator={false}
                  showsVerticalScrollIndicator={false}
                  contentInsetAdjustmentBehavior="never"
                >
                  <View style={{ width: '100%', height: viewerHeight }}>
                    <Image
                    accessible
                    accessibilityLabel={t("enlarged_photo")}
                    source={{ uri: displayedUri }}
                    style={StyleSheet.absoluteFill}
                    resizeMode="contain"
                    />
                    {displayedMarks.length > 0 && <PhotoInk strokes={displayedMarks} {...viewerMarksSize} />}
                  </View>
                </ScrollView>
              ) : (
                <View style={styles.viewerPhoto} onLayout={({ nativeEvent }) => setViewerHeight(nativeEvent.layout.height)}>
                  <Image
                  accessible
                  accessibilityLabel={t("enlarged_photo")}
                  source={{ uri: displayedUri }}
                  style={StyleSheet.absoluteFill}
                  resizeMode="contain"
                  />
                  {displayedMarks.length > 0 && <PhotoInk strokes={displayedMarks} {...viewerMarksSize} />}
                </View>
              )}
            </View>
          </SafeAreaView>
        </Modal>
      )}
      {showingPreview ? (
          <View style={styles.photoActions}>
            {changePhotoButton}
            {detail && <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("save_photo")}
              disabled={busy || displayedUri === failedUri}
              onPress={() => runPhotoAction(async () => {
                if (draftMarks && previousPath && !photo) {
                  await savePhotoMarks(previousPath, draftMarks);
                  setSavedMarks({ path: previousPath, marks: draftMarks });
                  setDraftMarks(undefined);
                  return;
                }
                if (!photo) return;
                const path = previousPath
                  ? await (detail.extra
                    ? replaceItemPhoto(detail.itemId, previousPath, photo, 'extra')
                    : replaceItemPhoto(detail.itemId, previousPath, photo))
                  : await (detail.extra ? attachItemPhoto(detail.itemId, photo, 'extra') : attachItemPhoto(detail.itemId, photo));
                detail.onSaved(path);
                setPhoto(undefined);
                setShowSources(false);
              }, t("couldnt_save_the_photo_try_again"))}
              style={({ pressed }) => [
                styles.photoButton, styles.saveButton, (busy || pressed || displayedUri === failedUri) && styles.dimmed,
              ]}
            >
              <Text style={styles.choiceLabel}>{t("save_photo")}</Text>
            </Pressable>}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={draftMarks ? t("cancel_drawing") : detail ? t("cancel_photo_selection") : t("remove_photo")}
              disabled={disabled}
              onPress={() => {
                setPhoto(undefined);
                setDraftMarks(undefined);
                setError(undefined);
                setShowSources(false);
                detail?.onCancelPreview?.();
              }}
              style={({ pressed }) => [styles.photoButton, (disabled || pressed) && styles.dimmed]}
            >
              <Text style={styles.choiceLabel}>{detail ? t("cancel") : t("remove_photo_2")}</Text>
            </Pressable>
          </View>
      ) : !previousPath ? (
        <View style={detail?.fillEmptyPage ? styles.emptyPhotoFrame : styles.photoChoiceGroup}>
          {!draft?.title && <Text accessibilityRole="header" style={styles.label}>{t("add_photos")}</Text>}
          <PhotoChoices disabled={disabled} onChoose={choose} />
        </View>
      ) : (
        <View style={styles.photoActions}>
          {changePhotoButton}
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => {
            if (replacementSource.current) return;
            setError(undefined);
            setConfirmDelete(true);
          }} style={({ pressed }) => [styles.photoButton, styles.deletePhotoButton, (pressed || busy) && styles.dimmed]}>
            <Text style={styles.deleteLabel}>{t("delete_photo")}</Text>
          </Pressable>
        </View>
      )}
      {error && !confirmDelete && !marking && <Text accessibilityRole="alert" style={screenStyles.body}>{error}</Text>}
      {displayedUri && (
          <Modal
            testID="photo-replacement-sheet"
            visible={showSources}
            transparent
            animationType="none"
            onShow={animateSheetIn}
            onRequestClose={() => setShowSources(false)}
            onDismiss={openSelectedSource}
          >
            <View style={styles.sheetOverlay}>
              <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={() => setShowSources(false)} />
              <Animated.View
                onLayout={(event) => { sheetHeight.current = event.nativeEvent.layout.height; }}
                style={{ transform: [{ translateY: sheetOffset }] }}
              >
                <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheet} accessibilityViewIsModal>
                  <View style={styles.sheetContent}>
                    <Text accessibilityRole="header" style={styles.dialogTitle}>{t("change_photo")}</Text>
                    <PhotoChoices disabled={!showSources || busy} onChoose={selectReplacement} />
                    <Pressable accessibilityRole="button" onPress={() => setShowSources(false)} style={styles.dialogButton}>
                      <Text style={styles.sourceLabel}>{t("cancel")}</Text>
                    </Pressable>
                  </View>
                </SafeAreaView>
              </Animated.View>
            </View>
          </Modal>
      )}
      {previousPath && (
          <DeleteConfirmation
            visible={confirmDelete}
            title={t("delete_this_photo")}
            message={t("only_the_attached_photo_will_be_deleted")}
            confirmLabel={t("confirm_photo_deletion")}
            busy={busy}
            error={error}
            onCancel={cancelDelete}
            onConfirm={deletePhoto}
          />
      )}
    </View>
  );
}

function PhotoChoices({ disabled, onChoose }: {
  disabled?: boolean;
  onChoose: (source: PhotoSource) => void;
}) {
  const { t } = useAppLanguage();
  return (
    <View style={styles.photoChoices}>
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={() => onChoose('camera')}
        style={({ pressed }) => [styles.choice, (disabled || pressed) && styles.dimmed]}
      >
        <PhotoSourceIcon source="camera" />
        <Text style={styles.sourceLabel}>{t("take_a_photo")}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("add_photos_from_library")}
        disabled={disabled}
        onPress={() => onChoose('album')}
        style={({ pressed }) => [styles.choice, (disabled || pressed) && styles.dimmed]}
      >
        <PhotoSourceIcon source="album" />
        <Text style={styles.sourceLabel}>{t("choose_from_library")}</Text>
      </Pressable>
    </View>
  );
}

function PhotoSourceIcon({ source }: { source: PhotoSource }) {
  return (
    <View style={styles.iconBadge} importantForAccessibility="no-hide-descendants">
      <View style={styles.sourceIcon}>
        {source === 'camera' ? (
          <>
            <View style={styles.cameraTop} />
            <View style={styles.cameraBody}>
              <View style={styles.cameraLens} />
            </View>
          </>
        ) : (
          <View style={styles.albumFrame}>
            <View style={styles.albumSun} />
            <View style={styles.albumMountain} />
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  drawBadge: {
    position: 'absolute', top: 8, left: 8, minHeight: 44, paddingHorizontal: 10,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12,
  },
  drawGlyph: { color: colors.text, fontSize: 18, fontWeight: '700' },
  expandBadge: {
    position: 'absolute', right: 8, bottom: 8, width: 34, height: 34, borderRadius: 17,
    backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  expandIcon: { color: colors.text, fontSize: 21, lineHeight: 24 },
  viewerOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20, backgroundColor: '#241A167A' },
  viewer: {
    padding: 4, borderRadius: 20, backgroundColor: colors.surface,
  },
  viewerClose: {
    position: 'absolute', top: 10, right: 10, zIndex: 1,
    width: 46, height: 46, alignItems: 'center', justifyContent: 'center',
    borderRadius: 23, backgroundColor: '#241A16A6',
  },
  viewerCloseIcon: { color: colors.surface, fontSize: 24 },
  viewerPhoto: { flex: 1, width: '100%', borderRadius: 16, overflow: 'hidden' },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: 16, backgroundColor: colors.surface, overflow: 'hidden' },
  placeholder: { padding: 20, borderRadius: 16, backgroundColor: colors.surface },
  photoPanel: { gap: 10, padding: 14, borderRadius: 16, backgroundColor: '#FFF8E9' },
  emptyPage: { flex: 1, justifyContent: 'center' },
  photoChoiceGroup: { gap: 10 },
  emptyPhotoFrame: {
    borderRadius: 16, backgroundColor: colors.surface, padding: 12, gap: 10,
  },
  photoChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: {
    flexGrow: 1,
    flexBasis: 108,
    backgroundColor: '#FFFCF5',
    borderColor: '#EDE1C8',
    borderWidth: 1,
    borderRadius: 14,
    minHeight: 80,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  sourceLabel: { color: colors.text, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  iconBadge: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  sourceIcon: { width: 22, height: 22 },
  cameraTop: { position: 'absolute', top: 2, left: 7, width: 8, height: 5, borderWidth: 1.5, borderColor: colors.text, borderRadius: 2 },
  cameraBody: {
    position: 'absolute', top: 5, left: 1, width: 20, height: 15, borderWidth: 1.5,
    borderColor: colors.text, borderRadius: 4, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  cameraLens: { width: 7, height: 7, borderRadius: 4, borderWidth: 1.5, borderColor: colors.text },
  albumFrame: {
    position: 'absolute', top: 3, left: 1, width: 20, height: 16,
    borderWidth: 1.5, borderColor: colors.text, borderRadius: 3, overflow: 'hidden',
  },
  albumSun: { position: 'absolute', top: 2, right: 2, width: 3, height: 3, borderRadius: 2, backgroundColor: colors.text },
  albumMountain: {
    position: 'absolute', top: 7, left: 2, width: 11, height: 11, borderTopWidth: 1.5,
    borderLeftWidth: 1.5, borderColor: colors.text, transform: [{ rotate: '45deg' }],
  },
  choiceLabel: { color: colors.text, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  photoButton: {
    minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 12, paddingHorizontal: 12,
    backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  replacePhoto: { marginRight: 'auto', flexDirection: 'row', gap: 6 },
  deletePhotoButton: { borderColor: '#DDBCB3' },
  replaceIcon: { color: colors.text, fontSize: 17, fontWeight: '700' },
  photoActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 6 },
  sheetOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#241A165C' },
  sheet: { backgroundColor: '#FFF8E9', borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  sheetContent: { width: '100%', maxWidth: 480, alignSelf: 'center', padding: 20, gap: 12 },
  dialogTitle: { color: colors.text, fontSize: 19, fontWeight: '700' },
  dialogButton: { minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 12, paddingHorizontal: 16 },
  deleteLabel: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  saveButton: { backgroundColor: colors.primary },
  dimmed: { opacity: 0.5 },
  label: { color: colors.text, fontSize: 16, fontWeight: '700' },
});
