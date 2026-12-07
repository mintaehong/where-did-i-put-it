import { useAppLanguage } from "./AppLanguage";
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import ChildFolders from './ChildFolders';
import FolderItems from './FolderItems';
import { colors } from './theme';

export default function LocationContents({ id, name }: { id: string; name: string }) {
  const { t } = useAppLanguage();
  const [tab, setTab] = useState<'items' | 'spaces'>('items');
  const [spaceCount, setSpaceCount] = useState<number>();
  const tabs = [
    { id: 'items', label: t("items") },
    { id: 'spaces', label: spaceCount === undefined ? t("spaces_6") : t("spaces_7", spaceCount) },
  ] as const;
  return (
    <View style={styles.contents}>
      <View accessibilityRole="tablist" style={styles.tabs}>
        {tabs.map(({ id, label }) => (
          <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }}
            onPress={() => setTab(id)} style={[styles.tab, tab === id && styles.active]}>
            <Text style={[styles.label, tab === id && styles.activeLabel]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={tab === 'items' ? styles.contents : styles.hidden}>
        <FolderItems folderId={id} locationName={name} />
      </View>
      <View style={tab === 'spaces' ? undefined : styles.hidden}>
        <ChildFolders parentId={id} onCountChange={setSpaceCount} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  contents: { gap: 16 },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.border },
  tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', padding: 8, borderBottomWidth: 3, borderBottomColor: 'transparent' },
  active: { borderBottomColor: colors.text },
  label: { color: colors.muted, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  activeLabel: { color: colors.text, fontWeight: '700' },
  hidden: { display: 'none' },
});
