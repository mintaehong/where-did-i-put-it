import { useAppLanguage } from "./AppLanguage";
import { useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors } from './theme';

export default function LayoutFloorPicker({ floors, selected, displayedNumbers, disabled, onSelect, onAdd }: {
  floors: number[];
  selected: number;
  displayedNumbers?: ReadonlyMap<number, number>;
  disabled?: boolean;
  onSelect: (floor: number) => void;
  onAdd?: () => void;
}) {
  const { t } = useAppLanguage();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  return (
    <View style={styles.panel}>
      {onAdd && (
        <Pressable accessibilityRole="button" accessibilityLabel={t("add_floor")} disabled={disabled}
          onPress={onAdd} style={styles.button}>
          <Text style={styles.label}>＋</Text>
        </Pressable>
      )}
      <ScrollView ref={scroll} nestedScrollEnabled style={styles.list}
        onContentSizeChange={() => {
          const index = floors.length - 1 - floors.indexOf(selected);
          scroll.current?.scrollTo({ y: Math.max(0, index) * 44, animated: false });
        }}>
        {floors.slice().reverse().map((floor) => {
          const number = displayedNumbers?.get(floor) ?? floor;
          return (
            <Pressable key={floor} accessibilityRole="button" accessibilityLabel={t("floor_2", number)} accessibilityState={{ selected: floor === selected }}
              disabled={disabled} onPress={() => onSelect(floor)} style={[styles.button, floor === selected && styles.active]}>
              <Text style={styles.label}>{t("floor_2", number)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { minWidth: 44, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 2 },
  list: { maxHeight: 132, flexGrow: 0 },
  button: { minWidth: 44, minHeight: 44, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  active: { backgroundColor: colors.primary },
  label: { color: colors.text, fontSize: 14, fontWeight: '700' },
});
