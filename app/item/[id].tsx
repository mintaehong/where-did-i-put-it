import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';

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
  const [item, setItem] = useState<Awaited<ReturnType<typeof getItemDetails>>>();
  const [loadError, setLoadError] = useState(false);
  const [savingFavorite, setSavingFavorite] = useState(false);
  const [favoriteError, setFavoriteError] = useState(false);
  const favoritePending = useRef(false);
  const favorite = item?.isFavorite === 1;
  const router = useRouter();
  const navigation = useNavigation();

  useEffect(() => {
    let active = true;
    getItemDetails(id).then(
      (details) => { if (active) setItem(details); },
      () => { if (active) setLoadError(true); },
    );
    return () => { active = false; };
  }, [id]);

  function updateItem(changes: Partial<NonNullable<Awaited<ReturnType<typeof getItemDetails>>>>) {
    const updatedAt = new Date().toISOString();
    setItem((previous) => previous ? { ...previous, ...changes, updatedAt } : previous);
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
        <Text accessibilityRole="alert" style={screenStyles.body}>물건을 불러오지 못했어요.</Text>
      ) : item === undefined ? (
        <ActivityIndicator accessibilityLabel="물건 불러오는 중" />
      ) : item === null ? (
        <Text style={screenStyles.body}>물건을 찾을 수 없어요.</Text>
      ) : (
        <>
          <View style={styles.titleRow}>
            <View style={styles.nameField}>
              <EditableName
                id={item.id}
                name={item.name}
                inputLabel="새 물건 이름"
                persistName={renameItem}
                onSaved={(name) => updateItem({ name })}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={favorite ? '자주 찾는 물건에서 해제' : '자주 찾는 물건으로 등록'}
              accessibilityState={{ selected: favorite, busy: savingFavorite }}
              disabled={savingFavorite}
              onPress={toggleFavorite}
              style={[styles.favoriteButton, favorite && styles.favoriteSelected]}
            >
              <Text style={styles.favoriteIcon}>{favorite ? '★' : '☆'}</Text>
            </Pressable>
          </View>
          {favoriteError && <Text accessibilityRole="alert" style={screenStyles.body}>자주 찾는 물건 설정을 저장하지 못했어요. 다시 시도해 주세요.</Text>}
          <ItemPhoto
            itemId={item.id}
            itemName={item.name}
            previousPath={item.photoPath}
            onSaved={(photoPath) => updateItem({ photoPath })}
          />
          {item.extraPhotoPath && (
            <>
              <Text accessibilityRole="header" style={screenStyles.sectionHeading}>추가 사진</Text>
              <ItemPhoto itemId={item.id} itemName={`${item.name} 추가`} previousPath={item.extraPhotoPath}
                extra onSaved={(extraPhotoPath) => updateItem({ extraPhotoPath })} />
            </>
          )}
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
        <Text style={styles.deleteLabel}>물건 삭제</Text>
      </Pressable>
      <DeleteConfirmation
        visible={confirming}
        title={`${itemName} 삭제할까요?`}
        message="첨부 사진도 함께 삭제돼요."
        confirmLabel="물건 삭제 확인"
        busy={busy}
        error={error ? '물건을 삭제하지 못했어요. 다시 시도해 주세요.' : undefined}
        onCancel={cancel}
        onConfirm={confirm}
      />
    </>
  );
}

const styles = StyleSheet.create({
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
