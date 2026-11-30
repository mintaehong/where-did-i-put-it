import { useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text } from 'react-native';

import DeleteConfirmation from './DeleteConfirmation';
import { deleteChildFolder, deleteRootFolder, type FolderContents } from './db/folders';
import { colors } from './theme';

export default function DeleteFolderAction({ id, name, coverPath, root = false, onDeleted }: {
  id: string;
  name: string;
  coverPath?: string | null;
  root?: boolean;
  onDeleted: () => void;
}) {
  const label = root ? '장소' : '위치';
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [contents, setContents] = useState<FolderContents>();
  const pending = useRef(false);
  const included = contents && [
    contents.folderCount > 0 && `하위 위치 ${contents.folderCount}곳`,
    contents.itemCount > 0 && `물건 ${contents.itemCount}개`,
  ].filter(Boolean).join(', ');

  async function confirm() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(false);
    try {
      const remove = root ? deleteRootFolder : deleteChildFolder;
      const outcome = contents ? await remove(id, contents) : await remove(id);
      if (outcome.status === 'deleted') {
        setConfirming(false);
        onDeleted();
        return;
      }
      if (outcome.status === 'confirm') setContents(outcome.contents);
      else setError(true);
    } catch {
      setError(true);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function closeConfirmation() {
    if (pending.current) return;
    setConfirming(false);
    setError(false);
    setContents(undefined);
  }

  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => {
        Keyboard.dismiss();
        setConfirming(true);
      }} style={styles.action}>
        <Text style={styles.deleteLabel}>{label} 삭제</Text>
      </Pressable>
      <DeleteConfirmation
        visible={confirming}
        title={contents ? `${name} 안의 내용까지 삭제할까요?` : `${name} ${label}를 삭제할까요?`}
        message={included
          ? `${included} 및 관련 사진이 함께 삭제돼요. 되돌릴 수 없어요.`
          : coverPath?.startsWith('place-covers/') ? `이 ${label}의 대표 사진도 함께 삭제돼요.` : undefined}
        confirmLabel={contents ? '모두 삭제' : error ? '다시 시도' : `${label} 삭제 확인`}
        confirmText={contents ? '모두 삭제' : error ? '다시 시도' : undefined}
        busy={busy}
        error={error ? `${label}를 삭제하지 못했어요. 다시 시도해 주세요.` : undefined}
        onCancel={closeConfirmation}
        onConfirm={confirm}
      />
    </>
  );
}

const styles = StyleSheet.create({
  action: { justifyContent: 'center', minHeight: 44, paddingHorizontal: 10 },
  deleteLabel: { color: colors.accent, fontSize: 14, fontWeight: '700' },
});
