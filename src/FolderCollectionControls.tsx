import { useAppLanguage, type MessageKey } from "./AppLanguage";
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from './theme';

const sortOptions = [
  { id: 'newest', label: "newest_first" },
  { id: 'oldest', label: "oldest_first" },
  { id: 'name', label: "name" },
] as const;
export type CollectionSort = typeof sortOptions[number]['id'];


export function sortCollection<Row extends { name: string }>(rows: Row[], sort: CollectionSort, language = 'ko') {
  if (sort === 'newest') return rows.slice().reverse();
  if (sort === 'name') {
    const collator = new Intl.Collator(language, { numeric: true, sensitivity: 'base' });
    return rows.slice().sort((first, second) => collator.compare(first.name, second.name));
  }
  return rows;
}

export function CollectionSortControl({ title, value, onChange }: {
  title: string;
  value: CollectionSort;
  onChange: (value: CollectionSort) => void;
}) {
  const { t } = useAppLanguage();
  const [open, setOpen] = useState(false);
  const current = sortOptions.find((option) => option.id === value);
  const close = () => setOpen(false);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${current ? t(current.label) : ''}`}
        accessibilityState={{ expanded: open }} onPress={() => setOpen(true)} style={styles.sortTrigger}>
        <View style={styles.sortIcon} importantForAccessibility="no-hide-descendants">
          <View style={styles.sortLines}>
            {[10, 7, 4].map((width) => <View key={width} style={[styles.sortLine, { width }]} />)}
          </View>
          <View style={styles.sortArrow}><View style={styles.sortArrowTip} /></View>
        </View>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.sortOverlay}>
          <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={close} />
          <View style={styles.sortMenu} accessibilityViewIsModal>
            <Text accessibilityRole="header" style={styles.sortTitle}>{title}</Text>
            {sortOptions.map(({ id, label }) => (
              <Pressable key={id} accessibilityRole="button" accessibilityLabel={t(label)}
                accessibilityState={{ selected: value === id }} onPress={() => { onChange(id); close(); }}
                style={[styles.sortOption, value === id && styles.sortSelected]}>
                <Text style={styles.sortLabel}>{t(label)}</Text>
                {value === id && <Text style={styles.sortLabel}>✓</Text>}
              </Pressable>
            ))}
          </View>
        </View>
      </Modal>
    </>
  );
}

export function CollectionViewToggle<Value extends string>({ options, value, onChange }: {
  options: readonly { value: Value; label: MessageKey; accessibilityLabel?: MessageKey }[];
  value: Value;
  onChange: (value: Value) => void;
}) {
  const { t } = useAppLanguage();
  return (
    <View style={styles.toggle}>
      <View pointerEvents="none" style={styles.track} />
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <Pressable key={option.value} accessibilityRole="button"
            accessibilityLabel={option.accessibilityLabel ? t(option.accessibilityLabel) : t("view_as", t(option.label))}
            accessibilityState={{ selected }} onPress={() => onChange(option.value)} style={styles.option}>
            <View style={[styles.pill, selected && styles.activePill]}>
              <Text style={[styles.label, selected && styles.activeLabel]}>{t(option.label)}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function CollectionAddButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [styles.addButton, pressed && styles.addButtonPressed]}>
      <Text style={styles.addLabel}>＋ {label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sortTrigger: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  sortIcon: {
    width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4,
  },
  sortLines: { gap: 3 },
  sortLine: { height: 1.5, borderRadius: 1, backgroundColor: colors.text },
  sortArrow: { width: 1.5, height: 12, backgroundColor: colors.text },
  sortArrowTip: {
    position: 'absolute', left: -2.4, bottom: 0, width: 6, height: 6,
    borderRightWidth: 1.5, borderBottomWidth: 1.5, borderColor: colors.text, transform: [{ rotate: '45deg' }],
  },
  sortLabel: { color: colors.text, fontSize: 14, fontWeight: '600' },
  sortOverlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#241A165C' },
  sortMenu: { width: '100%', maxWidth: 320, backgroundColor: colors.surface, borderRadius: 18, padding: 12, gap: 4 },
  sortTitle: { color: colors.text, fontSize: 16, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 8 },
  sortOption: {
    minHeight: 44, borderRadius: 10, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', gap: 8, paddingHorizontal: 10,
  },
  sortSelected: { backgroundColor: colors.primarySoft },
  toggle: { flexDirection: 'row', paddingHorizontal: 3 },
  track: {
    position: 'absolute', top: 5, bottom: 5, left: 0, right: 0,
    backgroundColor: '#F2EDE5', borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  option: { minWidth: 44, minHeight: 44, alignItems: 'stretch', justifyContent: 'center' },
  pill: { minHeight: 28, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 14 },
  activePill: { backgroundColor: colors.primary },
  label: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  activeLabel: { color: colors.text, fontWeight: '700' },
  addButton: {
    minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14,
    backgroundColor: colors.primary, paddingHorizontal: 16, paddingVertical: 10,
  },
  addButtonPressed: { backgroundColor: '#F6DB86' },
  addLabel: { color: colors.text, fontSize: 15, fontWeight: '700' },
});
