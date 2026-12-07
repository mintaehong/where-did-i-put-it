import { useAppLanguage } from "./AppLanguage";
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CoverPhotoOverlay, CoverPhotoRow, useCoverPhotoMenu } from './CoverPhotoMenu';
import dismissKeyboardIfOpen from './dismissKeyboardIfOpen';
import { NameInput } from './EditableName';
import FormSaveButton from './FormSaveButton';
import { photoPickerMessage, pickItemPhoto } from './pickItemPhoto';
import { createChildFolder, getFolderPath, updateFolderCover } from './db/folders';
import { itemPhotoUri } from './itemPhotoFiles';
import { placeIconForCover, placeIcons, storageIconForCover, storageIcons, type FolderCover, type PlaceCover } from './placeCovers';
import StorageIconView from './StorageIconView';
import { colors, screenStyles } from './theme';

type FolderPath = Awaited<ReturnType<typeof getFolderPath>>;

type SheetProps = {
  onClose: () => void;
} & (
  | { parentId: string; floorNumber?: number; onSaved: () => void }
  | { folderId: string; coverPath?: string | null; root?: boolean; onSaved: (coverPath: string) => void }
);

export default function FolderCoverSheet(props: SheetProps) {
  const { t } = useAppLanguage();
  const { onClose } = props;
  const parentId = 'parentId' in props ? props.parentId : undefined;
  const editing = 'folderId' in props;
  const root = editing && props.root;
  const initialPath = editing ? props.coverPath : undefined;
  const [path, setPath] = useState<FolderPath | null>();
  const [name, setName] = useState('');
  const [cover, setCover] = useState<FolderCover | PlaceCover>();
  const photoMenu = useCoverPhotoMenu();
  const [photoError, setPhotoError] = useState<string>();
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const pending = useRef(false);
  const nameEdited = useRef(false);
  const pickingPhoto = useRef(false);
  const parent = path?.at(-1);
  const initialPhoto = initialPath?.startsWith('place-covers/') ? itemPhotoUri(initialPath) : undefined;
  const initialIcon = editing && !initialPhoto
    ? (root ? placeIconForCover : storageIconForCover)(initialPath)
    : undefined;
  const selectedIcon = cover ? ('icon' in cover ? cover.icon : undefined) : initialIcon;
  const photoUri = cover ? ('photo' in cover ? cover.photo.uri : undefined) : initialPhoto;
  const unchangedIcon = cover && 'icon' in cover && initialIcon === cover.icon;
  const saveDisabled = picking || saving || !cover || Boolean(unchangedIcon) || (!editing && (!parent || !name.trim()));
  const title = editing ? t("change_cover_image") : t("add_a_space");

  useEffect(() => {
    if (!parentId) return;
    let active = true;
    getFolderPath(parentId).then(
      (folders) => { if (active) setPath(folders); },
      () => { if (active) setPath(null); },
    );
    return () => { active = false; };
  }, [parentId]);

  async function save() {
    const trimmed = name.trim();
    if (saveDisabled || !cover || pending.current || pickingPhoto.current) return;
    pending.current = true;
    setSaving(true);
    setSaveError(false);
    let coverPath: string | undefined;
    try {
      if ('folderId' in props) {
        coverPath = await updateFolderCover(props.folderId, cover, root ? 'root' : 'child');
      } else if (parent) {
        let folderCover: FolderCover;
        if ('photo' in cover) folderCover = cover;
        else {
          const icon = storageIcons.find(({ id }) => id === cover.icon);
          if (!icon) throw new Error(t("couldnt_find_the_space_icon"));
          folderCover = { icon: icon.id };
        }
        if (props.floorNumber && props.floorNumber !== 1) await createChildFolder(parent.id, trimmed, folderCover, props.floorNumber);
        else await createChildFolder(parent.id, trimmed, folderCover);
      }
    } catch {
      pending.current = false;
      setSaving(false);
      setSaveError(true);
      return;
    }

    Keyboard.dismiss();
    if ('folderId' in props && coverPath) props.onSaved(coverPath);
    else if ('parentId' in props) props.onSaved();
  }

  function close() {
    if (pending.current || pickingPhoto.current) return;
    if (dismissKeyboardIfOpen()) return;
    onClose();
  }

  async function choosePhoto(source: 'camera' | 'album') {
    if (pending.current || pickingPhoto.current) return;
    photoMenu.close();
    setPhotoError(undefined);
    pickingPhoto.current = true;
    setPicking(true);
    try {
      const selected = await pickItemPhoto(source);
      if (selected) setCover({ photo: selected });
    } catch (error) {
      setPhotoError(photoPickerMessage(error, t));
    } finally {
      pickingPhoto.current = false;
      setPicking(false);
    }
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={photoMenu.open ? photoMenu.close : close}>
      <View ref={photoMenu.host} collapsable={false} style={styles.overlay}>
        <Pressable accessible={false} disabled={saving || picking} style={StyleSheet.absoluteFill} onPress={close} />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          pointerEvents="box-none"
          style={styles.sheetPosition}
        >
          <SafeAreaView
            edges={['bottom', 'left', 'right']}
            style={styles.sheet}
            accessibilityViewIsModal
            accessibilityElementsHidden={photoMenu.open}
            importantForAccessibility={photoMenu.open ? 'no-hide-descendants' : 'auto'}
            onLayout={photoMenu.open ? photoMenu.reposition : undefined}
          >
            <View style={styles.header}>
              <Text accessibilityRole="header" style={styles.title}>{title}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t("close_2", title)} disabled={saving || picking} onPress={close} style={styles.close}>
                <Text style={styles.closeIcon}>×</Text>
              </Pressable>
            </View>
            <ScrollView style={styles.body} contentContainerStyle={styles.fields} keyboardShouldPersistTaps="never">
              {'parentId' in props && props.floorNumber !== undefined && (
                <Text style={styles.coverLabel}>{t("add_to_floor", props.floorNumber)}</Text>
              )}
              {!editing && path === undefined ? (
                <ActivityIndicator accessibilityLabel={t("loading_parent_location")} />
              ) : !editing && !path?.length ? (
                <Text accessibilityRole="alert" style={screenStyles.body}>
                  {path === null ? t("couldnt_load_the_parent_location") : t("couldnt_find_the_parent_location")}
                </Text>
              ) : (
                <>
                  {!editing && <View style={styles.nameField}>
                    <Text style={styles.coverLabel}>{t("space_name")}</Text>
                    <NameInput
                      accessibilityLabel={t("space_name")}
                      placeholder={t("e_g_desk_drawer")}
                      placeholderTextColor={colors.muted}
                      value={name}
                      editable={!saving}
                      onChangeText={(value) => {
                        nameEdited.current = true;
                        setName(value);
                      }}
                      onSubmitEditing={save}
                      returnKeyType="done"
                      style={styles.nameInput}
                    />
                  </View>}
                  <View style={styles.coverHeading}>
                    <Text accessibilityRole="header" style={styles.coverLabel}>{t("cover_image")}</Text>
                    {!editing && <Text style={styles.required}>{t("required")}</Text>}
                  </View>
                  <View style={styles.coverChoices}>
                    <View style={styles.icons}>
                      {(root ? placeIcons : storageIcons).map(({ id, name: iconName }) => (
                        <Pressable
                          key={id}
                          accessibilityRole="button"
                          accessibilityLabel={t(iconName)}
                          accessibilityState={{ selected: selectedIcon === id }}
                          disabled={saving || picking}
                          onPress={() => {
                            setCover({ icon: id });
                            if (!editing && !nameEdited.current) setName(t(iconName));
                            photoMenu.close();
                            setPhotoError(undefined);
                          }}
                          style={[styles.iconOption, selectedIcon === id && styles.selectedIcon]}
                        >
                          <StorageIconView icon={id} />
                          <Text style={styles.iconName}>{t(iconName)}</Text>
                        </Pressable>
                      ))}
                    </View>
                    <CoverPhotoRow menu={photoMenu} photoUri={photoUri} disabled={saving || picking} />
                  </View>
                  {photoError && <Text accessibilityRole="alert" style={screenStyles.body}>{photoError}</Text>}
                  {saveError && <Text accessibilityRole="alert" style={screenStyles.body}>
                    {editing ? t("couldnt_save_the_cover_image") : t("couldnt_save_the_storage_location")} {' '}{t("try_again_2")}</Text>}
                </>
              )}
            </ScrollView>
            {(editing || parent) && (
              <FormSaveButton label={editing ? t("save_cover_image") : t("save_space")} saving={saving} disabled={saveDisabled} onPress={save} />
            )}
          </SafeAreaView>
        </KeyboardAvoidingView>
        <CoverPhotoOverlay menu={photoMenu} onChoose={choosePhoto} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: '#241A165C' },
  sheetPosition: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '84%', backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 20, paddingTop: 10, paddingBottom: 12, gap: 8,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { color: colors.text, fontSize: 19, fontWeight: '700', flexShrink: 1 },
  close: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  closeIcon: { color: colors.muted, fontSize: 24 },
  body: { flexGrow: 0, flexShrink: 1 },
  fields: { gap: 8 },
  nameField: { gap: 6, marginTop: 2 },
  nameInput: {
    minHeight: 46, borderRadius: 12, backgroundColor: '#FBF8F2',
    borderWidth: 1, borderColor: colors.border, borderBottomColor: colors.border,
    paddingHorizontal: 12, paddingVertical: 8, fontSize: 16, fontWeight: '500',
  },
  coverHeading: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  coverLabel: { color: colors.text, fontSize: 15, fontWeight: '700' },
  required: { color: colors.muted, fontSize: 12 },
  coverChoices: { gap: 8 },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconOption: {
    flexBasis: '30%', flexGrow: 1, minHeight: 60, alignItems: 'center', justifyContent: 'center',
    padding: 5, gap: 3, backgroundColor: '#FFF9ED', borderRadius: 12, borderWidth: 1, borderColor: '#EDE1C8',
  },
  selectedIcon: { backgroundColor: colors.primary, borderColor: '#A17A22' },
  iconName: { color: colors.text, fontSize: 13, fontWeight: '600', textAlign: 'center' },
});
