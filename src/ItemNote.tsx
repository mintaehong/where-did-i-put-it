import { useAppLanguage } from "./AppLanguage";
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { saveItemNote } from './db/items';
import { colors, screenStyles } from './theme';

type NoteProps = {
  itemId: string;
  note: string | null;
  onSaved: (note: string | null) => void;
} | {
  note: string;
  onChange: (note: string) => void;
  disabled: boolean;
};

export default function ItemNote(props: NoteProps) {
  const { t } = useAppLanguage();
  const { note } = props;
  const detail = 'itemId' in props ? props : undefined;
  const creation = 'onChange' in props ? props : undefined;
  const [editor, setDraft] = useState<string>();
  const draft = creation?.note ?? editor;
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef(false);
  const changed = draft !== undefined && draft.trim() !== (note ?? '');

  async function save() {
    if (!detail || draft === undefined || !changed || pending.current) return;
    pending.current = true;
    setSaving(true);
    setFailed(false);
    try {
      detail.onSaved(await saveItemNote(detail.itemId, draft));
      setDraft(undefined);
    } catch {
      setFailed(true);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={styles.label}>{t("note")}</Text>
        {creation ? null : draft === undefined ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={note ? t("edit_note") : t("add_a_note")}
            onPress={() => setDraft(note ?? '')}
            style={({ pressed }) => [styles.action, pressed && styles.disabled]}
          >
            <Text style={styles.actionText}>{note ? t("edit") : t("add")}</Text>
          </Pressable>
        ) : (
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" accessibilityLabel={t("save_note")} disabled={saving || !changed} onPress={save}
              style={[styles.icon, styles.save, (saving || !changed) && styles.disabled]}>
              <Text style={styles.saveIcon}>✓</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t("cancel_editing_note")} disabled={saving} onPress={() => {
              setDraft(undefined);
              setFailed(false);
            }} style={[styles.icon, styles.cancel]}>
              <Text style={styles.cancelIcon}>×</Text>
            </Pressable>
          </View>
        )}
      </View>
      {draft === undefined ? (
        note && <Text style={[styles.noteArea, styles.noteText]}>{note}</Text>
      ) : (
        <TextInput
          accessibilityLabel={creation ? t("item_note") : t("note_text")}
          placeholder={t("e_g_inside_the_black_pouch")}
          placeholderTextColor={colors.muted}
          autoFocus={Boolean(detail)}
          multiline
          editable={!saving && !creation?.disabled}
          value={draft}
          onChangeText={creation?.onChange ?? setDraft}
          style={[styles.noteArea, styles.noteText, styles.input]}
        />
      )}
      {failed && <Text accessibilityRole="alert" style={screenStyles.body}>{t("couldnt_save_the_note_try_again")}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, padding: 12 },
  heading: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  label: { color: colors.text, fontSize: 16, fontWeight: '700' },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  actionText: { color: '#69511B', fontSize: 14, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 6 },
  icon: { width: 44, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  save: { backgroundColor: '#69511B' },
  saveIcon: { color: colors.surface, fontSize: 22, fontWeight: '700' },
  cancel: { backgroundColor: '#F8F5EF' },
  cancelIcon: { color: colors.text, fontSize: 24 },
  disabled: { opacity: 0.5 },
  noteArea: { backgroundColor: '#FFF8E9', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  noteText: { color: colors.text, fontSize: 15, lineHeight: 22 },
  input: { minHeight: 76, textAlignVertical: 'top' },
});
