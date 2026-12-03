import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import FormSaveButton from '../../src/FormSaveButton';
import ItemLocation from '../../src/ItemLocation';
import ItemNote from '../../src/ItemNote';
import ItemPhoto from '../../src/ItemPhoto';
import ItemScreenScroll from '../../src/ItemScreenScroll';
import { getFolderPath } from '../../src/db/folders';
import { createItem, createItems, type ItemDraft } from '../../src/db/items';
import { colors, screenStyles } from '../../src/theme';

type FolderPath = Awaited<ReturnType<typeof getFolderPath>>;
type DraftRow = ItemDraft & { id: number; note: string };
const emptyDraft = (id: number): DraftRow => ({ id, name: '', note: '' });

export default function NewItemScreen() {
  const { folderId } = useLocalSearchParams<{ folderId?: string }>();
  return <NewItem key={folderId} folderId={folderId} />;
}

function NewItem({ folderId }: { folderId?: string }) {
  const router = useRouter();
  const navigation = useNavigation();
  const [origin, setOrigin] = useState<FolderPath | null>();
  const [path, setPath] = useState<FolderPath>([]);
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [expanded, setExpanded] = useState<number>();
  const [addingPhotoFor, setAddingPhotoFor] = useState<number>();
  const [entry, setEntry] = useState('');
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const nextId = useRef(1);
  const entryInput = useRef<ComponentRef<typeof TextInput>>(null);
  const pending = useRef(false);
  const pickingPhoto = useRef(false);
  const destination = path.at(-1);
  const entryName = entry.trim();
  const unnamedRows = rows.some(({ name }) => !name.trim());
  const count = rows.length;
  const saveDisabled = picking || saving || !destination || count === 0 || unnamedRows;

  useEffect(() => {
    if (!folderId) {
      setOrigin([]);
      return;
    }
    let active = true;
    getFolderPath(folderId).then(
      (folders) => {
        if (!active) return;
        setOrigin(folders);
        setPath(folders);
      },
      () => { if (active) setOrigin(null); },
    );
    return () => { active = false; };
  }, [folderId]);

  function addEntry() {
    if (!entryName || pending.current || pickingPhoto.current) return;
    const row = { ...emptyDraft(nextId.current++), name: entryName };
    setRows((current) => [...current, row]);
    setEntry('');
    setExpanded(undefined);
    setSaveError(false);
    entryInput.current?.focus();
  }

  function updateRow(id: number, changes: Partial<ItemDraft>) {
    setRows((current) => current.map((row) => row.id === id ? { ...row, ...changes } : row));
  }

  function setPhotoPicking(active: boolean) {
    pickingPhoto.current = active;
    setPicking(active);
  }

  function details(row: DraftRow) {
    const extras = row.extraPhotos ?? [];
    return (
      <>
        <ItemPhoto title="사진 추가" photo={row.photo} onChange={(photo) => {
          if (!photo && extras.length) updateRow(row.id, { photo: extras[0], extraPhotos: extras.slice(1) });
          else updateRow(row.id, { photo });
        }}
          disabled={saving} onPickingChange={setPhotoPicking} />
        {extras.map((photo, index) => (
          <ItemPhoto key={index} photo={photo}
            onChange={(updated) => updateRow(row.id, {
              extraPhotos: extras.flatMap((current, position) => position === index ? (updated ? [updated] : []) : [current]),
            })}
            disabled={saving} onPickingChange={setPhotoPicking} />
        ))}
        {row.photo && (
          <>
            {addingPhotoFor === row.id && (
              <ItemPhoto onChange={(photo) => {
                if (!photo) return;
                updateRow(row.id, { extraPhotos: [...extras, photo] });
                setAddingPhotoFor(undefined);
              }} disabled={saving} onPickingChange={setPhotoPicking} />
            )}
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: addingPhotoFor === row.id }}
              disabled={saving || picking} onPress={() => setAddingPhotoFor(addingPhotoFor === row.id ? undefined : row.id)}
              style={styles.morePhotos}>
              <Text style={styles.label}>{addingPhotoFor === row.id ? '사진 추가 닫기' : '＋ 사진 추가'}</Text>
            </Pressable>
          </>
        )}
        <ItemNote note={row.note} onChange={(note) => updateRow(row.id, { note })} disabled={saving} />
      </>
    );
  }

  async function save() {
    if (saveDisabled || !destination || pending.current || pickingPhoto.current) return;
    pending.current = true;
    setSaving(true);
    setSaveError(false);
    try {
      const drafts: ItemDraft[] = rows.map(({ name, note, photo, extraPhotos }) => ({
        name: name.trim(), note, photo, ...(extraPhotos?.length ? { extraPhotos } : {}),
      }));
      const first = drafts[0];
      if (drafts.length === 1 && !first.extraPhotos?.length) {
        await createItem(destination.id, first.name, { photo: first.photo, note: first.note });
      } else {
        await createItems(destination.id, drafts);
      }
    } catch {
      pending.current = false;
      setSaving(false);
      setSaveError(true);
      return;
    }
    if (!navigation.isFocused()) {
      setRows([]);
      setEntry('');
      setExpanded(undefined);
      setPath(origin ?? []);
      pending.current = false;
      setSaving(false);
      return;
    }
    finish();
  }

  function finish() {
    if (router.canGoBack()) router.back();
    else if (origin && origin.length > 1 && folderId) {
      router.replace({ pathname: '/folder/[id]', params: { id: folderId } });
    } else {
      router.replace({ pathname: '/storage', params: folderId ? { locationId: folderId } : {} });
    }
  }

  return (
    <ItemScreenScroll>
      {origin === undefined ? (
        <ActivityIndicator accessibilityLabel="보관 위치 불러오는 중" />
      ) : origin === null || (folderId && !destination) ? (
        <Text accessibilityRole="alert" style={screenStyles.body}>
          {origin === null ? '보관 위치를 불러오지 못했어요.' : '보관 위치를 찾을 수 없어요.'}
        </Text>
      ) : (
        <>
          <ItemLocation folderId={destination?.id} path={path} onMoved={(_folder, nextPath) => setPath(nextPath)} disabled={saving} />
          <View style={styles.entry}>
            <TextInput ref={entryInput} accessibilityLabel="물건 이름" placeholder="물건 이름"
              placeholderTextColor={colors.muted} value={entry} onChangeText={setEntry} editable={!saving}
              returnKeyType="done" returnKeyLabel="추가" submitBehavior="submit"
              onSubmitEditing={addEntry} style={styles.rowInput} />
            <Pressable accessibilityRole="button" accessibilityLabel="목록에 물건 추가" disabled={!entryName || picking || saving}
              onPress={addEntry} style={[styles.add, (!entryName || picking || saving) && styles.disabled]}>
              <Text style={styles.label}>추가</Text>
            </Pressable>
          </View>
          {rows.length > 0 && (
            <View style={styles.listSection}>
              <Text accessibilityRole="header" style={screenStyles.sectionHeading}>저장할 물건 {rows.length}개</Text>
              <View style={styles.list}>
                {rows.map((row, index) => {
                  const photoCount = Number(Boolean(row.photo)) + (row.extraPhotos?.length ?? 0);
                  const photoStatus = photoCount ? `사진 ${photoCount}장` : '사진 없음';
                  return (
                    <View key={row.id} style={index > 0 && styles.divider}>
                      <Pressable accessibilityRole="button" accessibilityLabel={row.name.trim() || '이름 없는 물건'}
                        accessibilityHint={photoStatus}
                        accessibilityState={{ expanded: expanded === row.id }}
                        disabled={picking || saving} onPress={() => setExpanded((id) => id === row.id ? undefined : row.id)}
                        style={styles.listRow}>
                        <View style={styles.itemName}>
                          <Text numberOfLines={1} style={styles.label}>{row.name.trim() || '이름 없는 물건'}</Text>
                          <Text style={styles.photoHint}>{photoStatus}</Text>
                        </View>
                        <Text style={styles.indicator}>{expanded === row.id ? '⌃' : '⌄'}</Text>
                      </Pressable>
                      {expanded === row.id && (
                        <View style={styles.details}>
                          <TextInput accessibilityLabel="담은 물건 이름" placeholder="물건 이름"
                            placeholderTextColor={colors.muted} value={row.name} editable={!saving}
                            onChangeText={(name) => updateRow(row.id, { name })} style={styles.editInput} />
                          {details(row)}
                          <Pressable accessibilityRole="button" disabled={picking || saving} onPress={() => {
                            setRows((current) => current.filter(({ id }) => id !== row.id));
                            setExpanded(undefined);
                          }} style={styles.remove}>
                            <Text style={styles.removeLabel}>목록에서 빼기</Text>
                          </Pressable>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            </View>
          )}
          {unnamedRows && (
            <Text style={screenStyles.body}>이름이 비어 있는 물건이 있어요.</Text>
          )}
          {saveError && <Text accessibilityRole="alert" style={screenStyles.body}>물건을 저장하지 못했어요. 다시 시도해 주세요.</Text>}
          <FormSaveButton label={count > 1 ? `물건 ${count}개 저장` : '물건 저장'}
            saving={saving} disabled={saveDisabled} onPress={save} />
        </>
      )}
    </ItemScreenScroll>
  );
}

const styles = StyleSheet.create({
  entry: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 6, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14 },
  rowInput: {
    flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: 8, fontSize: 16, color: colors.text,
  },
  add: { minHeight: 44, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft, borderRadius: 10 },
  listSection: { gap: 8 },
  list: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  listRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 8 },
  itemName: { flex: 1, gap: 2 },
  photoHint: { color: colors.muted, fontSize: 13 },
  morePhotos: { minHeight: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft, borderRadius: 12 },
  indicator: { color: colors.muted, fontSize: 15 },
  details: { gap: 10, paddingHorizontal: 12, paddingBottom: 8 },
  editInput: { minHeight: 44, paddingHorizontal: 4, borderBottomWidth: 1, borderColor: colors.border, fontSize: 16, color: colors.text },
  remove: { minHeight: 44, alignSelf: 'flex-end', justifyContent: 'center', paddingHorizontal: 8 },
  removeLabel: { color: colors.accent, fontSize: 14, fontWeight: '600' },
  label: { color: colors.text, fontSize: 15, fontWeight: '700' },
  disabled: { color: colors.muted, opacity: 0.55 },
});
