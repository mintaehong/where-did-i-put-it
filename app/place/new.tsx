import { Stack, useNavigation, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';

import { CoverPhotoOverlay, CoverPhotoRow, useCoverPhotoMenu } from '../../src/CoverPhotoMenu';
import { createRootFolder } from '../../src/db/folders';
import { NameInput } from '../../src/EditableName';
import FormSaveButton from '../../src/FormSaveButton';
import ItemScreenScroll from '../../src/ItemScreenScroll';
import { pickItemPhoto } from '../../src/pickItemPhoto';
import { placeIcons, type PlaceCover } from '../../src/placeCovers';
import StorageIconView from '../../src/StorageIconView';
import { colors, screenStyles } from '../../src/theme';

export default function NewPlaceScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const [name, setName] = useState('');
  const [cover, setCover] = useState<PlaceCover>();
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [photoError, setPhotoError] = useState<string>();
  const [saveError, setSaveError] = useState(false);
  const nameEdited = useRef(false);
  const pending = useRef(false);
  const photoMenu = useCoverPhotoMenu();
  const photoUri = cover && 'photo' in cover ? cover.photo.uri : undefined;
  const busy = picking || saving;

  useEffect(() => {
    if (!photoMenu.open) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      photoMenu.close();
      return true;
    });
    return () => subscription.remove();
  }, [photoMenu.open, photoMenu.close]);

  async function choosePhoto(source: 'camera' | 'album') {
    if (pending.current) return;
    photoMenu.close();
    Keyboard.dismiss();
    pending.current = true;
    setPicking(true);
    setPhotoError(undefined);
    try {
      const photo = await pickItemPhoto(source);
      if (photo) setCover({ photo });
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : '사진을 열지 못했어요.');
    } finally {
      pending.current = false;
      setPicking(false);
    }
  }

  async function save() {
    const trimmed = name.trim();
    if (!trimmed || !cover || pending.current) return;
    pending.current = true;
    setSaving(true);
    setSaveError(false);
    try {
      await createRootFolder(trimmed, cover);
    } catch {
      pending.current = false;
      setSaving(false);
      setSaveError(true);
      return;
    }
    if (navigation.isFocused()) {
      Keyboard.dismiss();
      router.dismissTo('/');
    } else {
      nameEdited.current = false;
      setName('');
      setCover(undefined);
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <View ref={photoMenu.host} collapsable={false} style={styles.screen}>
      <View
        style={styles.screen}
        accessibilityElementsHidden={photoMenu.open}
        importantForAccessibility={photoMenu.open ? 'no-hide-descendants' : 'auto'}
      >
        <ItemScreenScroll>
          <Stack.Screen options={{ title: '장소 추가' }} />
          <View style={styles.nameField}>
            <Text style={styles.label}>장소 이름</Text>
            <NameInput
              accessibilityLabel="장소 이름"
              placeholder="예: 회사"
              placeholderTextColor={colors.muted}
              value={name}
              onChangeText={(value) => {
                nameEdited.current = true;
                setName(value);
              }}
              onSubmitEditing={save}
              editable={!busy}
              returnKeyType="done"
              style={styles.nameInput}
            />
          </View>
          <View style={styles.coverCard}>
            <View style={styles.heading}>
              <Text accessibilityRole="header" style={styles.label}>대표 이미지</Text>
              <Text style={styles.required}>필수</Text>
            </View>
            <View style={styles.choices}>
              {placeIcons.map(({ id, name: iconName }) => {
                const selected = cover && 'icon' in cover && cover.icon === id;
                return (
                  <Pressable
                    key={id}
                    accessibilityRole="button"
                    accessibilityLabel={`${iconName} 아이콘`}
                    accessibilityState={{ selected: Boolean(selected) }}
                    disabled={busy}
                    onPress={() => {
                      setCover({ icon: id });
                      if (!nameEdited.current) setName(iconName);
                      setPhotoError(undefined);
                    }}
                    style={[styles.iconOption, selected && styles.selected]}
                  >
                    <StorageIconView icon={id} />
                    <Text style={styles.buttonLabel}>{iconName}</Text>
                  </Pressable>
                );
              })}
            </View>
            <CoverPhotoRow menu={photoMenu} photoUri={photoUri} photoLabel="선택한 장소 사진" disabled={busy} />
            {photoError && <Text accessibilityRole="alert" style={screenStyles.body}>{photoError}</Text>}
          </View>
          {saveError && <Text accessibilityRole="alert" style={screenStyles.body}>장소를 저장하지 못했어요. 다시 시도해 주세요.</Text>}
          <FormSaveButton label="장소 저장" saving={saving} disabled={busy || !name.trim() || !cover} onPress={save} />
        </ItemScreenScroll>
      </View>
      <CoverPhotoOverlay menu={photoMenu} onChoose={choosePhoto} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  nameField: { gap: 6 },
  nameInput: {
    minHeight: 46, borderRadius: 12, backgroundColor: '#FBF8F2', borderWidth: 1,
    borderColor: colors.border, borderBottomColor: colors.border, paddingHorizontal: 12, paddingVertical: 8,
    fontSize: 16, fontWeight: '500',
  },
  coverCard: { gap: 8 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { color: colors.text, fontSize: 16, fontWeight: '700' },
  required: { color: colors.muted, fontSize: 12 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconOption: {
    flexGrow: 1, flexBasis: '30%', minWidth: 58, minHeight: 60,
    alignItems: 'center', justifyContent: 'center', gap: 3, padding: 5, borderRadius: 12,
    backgroundColor: '#FFF9ED', borderWidth: 1, borderColor: '#EDE1C8',
  },
  selected: { backgroundColor: colors.primary, borderColor: '#A17A22' },
  buttonLabel: { color: colors.text, fontSize: 13, fontWeight: '600' },
});
