import { useAppLanguage } from "./AppLanguage";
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
  const { t } = useAppLanguage();
  const label = root ? t("place") : t("space");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [contents, setContents] = useState<FolderContents>();
  const pending = useRef(false);
  const included = contents && [
    contents.folderCount > 0 && t("spaces_5", contents.folderCount),
    contents.itemCount > 0 && t("items_4", contents.itemCount),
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
        <Text style={styles.deleteLabel}>{t("delete_location_action", label)}</Text>
      </Pressable>
      <DeleteConfirmation
        visible={confirming}
        title={contents ? t("delete_and_everything_inside_it", name) : t("delete_3", name, label)}
        message={included
          ? t("and_related_photos_will_be_deleted_this", included)
          : coverPath?.startsWith('place-covers/') ? t("this_s_cover_photo_will_also_be", label) : undefined}
        confirmLabel={contents ? t("delete_all") : error ? t("try_again") : t("confirm_deletion", label)}
        confirmText={contents ? t("delete_all") : error ? t("try_again") : undefined}
        busy={busy}
        error={error ? t("couldnt_delete_this_try_again", label) : undefined}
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
