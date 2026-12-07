import { useAppLanguage } from "./AppLanguage";
import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Button, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { listChildFolders, listFolderFloors, type FolderFloor } from './db/folders';
import { CollectionAddButton, CollectionViewToggle } from './FolderCollectionControls';
import FolderThumbnail from './FolderThumbnail';
import FolderCoverSheet from './FolderCoverSheet';
import LayoutFloorPicker from './LayoutFloorPicker';
import SpaceLayout from './SpaceLayout';
import { colors, screenStyles } from './theme';

const viewOptions = [
  { value: 'layout', label: "layout", accessibilityLabel: "view_space_layout" },
  { value: 'list', label: "list", accessibilityLabel: "view_spaces_as_a_list" },
] as const;

type FolderList =
  | { status: 'loading' | 'error' }
  | { status: 'ready'; folders: Awaited<ReturnType<typeof listChildFolders>>; floors: FolderFloor[] };

export default function ChildFolders({ parentId, onCountChange }: { parentId: string; onCountChange: (count?: number) => void }) {
  const { t } = useAppLanguage();
  const [result, setResult] = useState<FolderList>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [adding, setAdding] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [view, setView] = useState<'layout' | 'list'>('layout');
  const [editingLayout, setEditingLayout] = useState(false);
  const [floorNumber, setFloorNumber] = useState(1);

  useFocusEffect(useCallback(() => {
    let active = true;
    Promise.all([listChildFolders(parentId), listFolderFloors(parentId)]).then(
      ([folders, floors]) => {
        if (active) {
          setResult({ status: 'ready', folders, floors });
          onCountChange(folders.length);
        }
      },
      () => {
        if (active) {
          setResult({ status: 'error' });
          onCountChange(undefined);
        }
      },
    );
    return () => {
      active = false;
    };
  }, [parentId, attempt, onCountChange]));

  if (result.status === 'loading') {
    return <ActivityIndicator accessibilityLabel={t("loading_storage_places")} />;
  }
  if (result.status === 'error') {
    return (
      <>
        <Text style={screenStyles.body}>{t("couldnt_load_the_storage_place")}</Text>
        <Button title={t("try_again")} onPress={() => {
          setResult({ status: 'loading' });
          setAttempt((previous) => previous + 1);
        }} />
      </>
    );
  }
  if (result.status !== 'ready') return null;
  const { folders, floors } = result;
  const floor = floors.find(({ number }) => number === floorNumber) ?? floors[0] ?? { number: 1, outline: null };
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <View style={styles.headingGroup}>
          <Text accessibilityRole="header" style={screenStyles.sectionHeading}>{t("storage_spaces")}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("about_storage_spaces")}
            accessibilityState={{ expanded: showHelp }}
            onPress={() => setShowHelp(true)}
            style={styles.helpButton}
          >
            <Text style={styles.helpIcon}>?</Text>
          </Pressable>
        </View>
        <View style={styles.sectionControls}>
          <CollectionViewToggle options={viewOptions} value={view} onChange={setView} />
        </View>
      </View>
      <Modal visible={showHelp} transparent animationType="fade" onRequestClose={() => setShowHelp(false)}>
        <View style={styles.helpOverlay}>
          <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={() => setShowHelp(false)} />
          <View accessibilityViewIsModal style={styles.helpCard}>
            <Text accessibilityRole="header" style={screenStyles.sectionHeading}>{t("storage_spaces")}</Text>
            <Text style={screenStyles.body}>{t("you_can_add_multiple_spaces_inside_any")}</Text>
            <View
              accessible
              accessibilityLabel={t("inside_home_my_room_inside_my_room")}
              style={styles.helpTree}
            >
              <Text style={styles.helpTreeRoot}>{t("home_2")}</Text>
              <View style={styles.helpBranch}>
                <Text style={styles.helpTreeRoom}>{t("my_room")}</Text>
                <View style={styles.helpBranch}>
                  <Text style={styles.helpTreeNode}>{t("desk")}</Text>
                  <Text style={styles.helpTreeNode}>{t("drawer")}</Text>
                  <View style={styles.helpBranch}>
                    <Text style={styles.helpTreeNode}>{t("box")}</Text>
                  </View>
                  <Text style={styles.helpTreeNode}>{t("wardrobe")}</Text>
                </View>
              </View>
            </View>
            <Pressable accessibilityRole="button" onPress={() => setShowHelp(false)} style={styles.helpClose}>
              <Text style={styles.helpCloseLabel}>{t("close")}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      {folders.length === 0 && (
        <Text style={screenStyles.body}>{t("there_are_no_storage_spaces_here_yet")}</Text>
      )}
      {view === 'layout' && (
        <View style={styles.layoutRow}>
          <View accessibilityElementsHidden={editingLayout} importantForAccessibility={editingLayout ? 'no-hide-descendants' : 'auto'}>
            <LayoutFloorPicker floors={floors.length ? floors.map(({ number }) => number) : [1]} selected={floor.number} onSelect={setFloorNumber} />
          </View>
          <View style={styles.plan}>
            <SpaceLayout folders={folders} floors={floors} parentId={parentId} previewFloor={floor.number}
              editing={editingLayout} onClose={() => setEditingLayout(false)} onSaved={(layouts, additions, selected, deletions, renumbered) => {
                const byId = new Map(layouts.flatMap(({ floorNumber, positions }) =>
                  positions.map((position) => [position.id, { ...position, floorNumber }] as const)));
                const outlines = new Map(layouts.filter(({ outline }) => outline).map(({ floorNumber, outline }) => [floorNumber, JSON.stringify(outline)]));
                const removedFloors = new Set(deletions.map(({ floorNumber }) => floorNumber));
                const removedFolders = new Set(deletions.flatMap(({ folderIds }) => folderIds));
                setResult((current) => current.status === 'ready' ? {
                  ...current,
                  floors: [...current.floors, ...additions.map((number) => ({ number, outline: null }))]
                    .filter(({ number }) => !removedFloors.has(number))
                    .map(({ number, outline }) => ({ number: renumbered?.get(number) ?? number, outline: outlines.get(number) ?? outline })),
                  folders: current.folders.filter(({ id }) => !removedFolders.has(id)).map((folder) => {
                    const position = byId.get(folder.id);
                    const previousFloor = position?.floorNumber ?? folder.floorNumber ?? 1;
                    const floorNumber = renumbered?.get(previousFloor) ?? previousFloor;
                    return position ? {
                      ...folder, floorNumber,
                      layoutX: position.x, layoutY: position.y, layoutWidth: position.width, layoutHeight: position.height,
                    } : floorNumber === previousFloor ? folder : { ...folder, floorNumber };
                  }),
                } : current);
                if (removedFolders.size) onCountChange(folders.length - removedFolders.size);
                setFloorNumber(renumbered?.get(selected) ?? selected);
              }} />
            {!editingLayout && (
              <Pressable accessibilityRole="button" onPress={() => setEditingLayout(true)} style={styles.editTrigger}>
                <Text style={styles.editLabel}>{t("edit_layout")}</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
      {folders.length > 0 && view === 'list' && <View style={styles.folderList}>{folders.map((folder, index) => {
        const preview = [folder.firstChildName, folder.secondChildName].filter(Boolean).join(' · ');
        const extraCount = (folder.childCount ?? 0) - 2;
        const items = [folder.firstItemName, folder.secondItemName].filter(Boolean).join(' · ');
        const extraItems = (folder.itemCount ?? 0) - 2;
        const hint = [
          preview && t("spaces_2", preview, extraCount > 0 ? t("more_spaces_spoken", extraCount) : ''),
          items && t("items_3", items, extraItems > 0 ? t("more_items_spoken", extraItems) : ''),
        ].filter(Boolean).join('. ');
        return (
          <Link
            key={folder.id}
            href={{ pathname: '/folder/[id]', params: { id: folder.id } }}
            push
            asChild
          >
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={folder.name}
              accessibilityHint={hint || undefined}
            >
              <View style={[styles.folder, index > 0 && styles.rowBorder]}>
                <FolderThumbnail name={folder.name} coverPath={folder.coverPath} />
                <View style={styles.folderText}>
                  <Text style={styles.folderName}>{folder.name}{floors.length > 1 ? t("floor", folder.floorNumber ?? 1) : ''}</Text>
                  {preview !== '' && (
                    <View style={styles.preview}>
                      <Text style={styles.previewLabel}>{t("spaces_3")}</Text>
                      <Text numberOfLines={1} style={[styles.previewText, styles.previewNames]}>{preview}</Text>
                      {extraCount > 0 && <Text style={styles.previewText}>{t("more_spaces", extraCount)}</Text>}
                    </View>
                  )}
                  {items !== '' && (
                    <View style={styles.preview}>
                      <Text style={styles.previewLabel}>{t("stored_items")}</Text>
                      <Text numberOfLines={1} style={[styles.previewText, styles.previewNames]}>{items}</Text>
                      {extraItems > 0 && <Text style={styles.previewText}>{t("more_items", extraItems)}</Text>}
                    </View>
                  )}
                </View>
                <Text accessible={false} style={styles.chevron}>›</Text>
              </View>
            </Pressable>
          </Link>
        );
      })}</View>}
      <CollectionAddButton label={t("add_a_space")} onPress={() => setAdding(true)} />
      {adding && (
        <FolderCoverSheet
          parentId={parentId}
          floorNumber={floors.length > 1 ? floor.number : undefined}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            setAttempt((previous) => previous + 1);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  sectionControls: { marginLeft: 'auto' },
  layoutRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  plan: { flex: 1, minWidth: 0 },
  editTrigger: { position: 'absolute', top: 4, right: 8, zIndex: 1, minHeight: 44, justifyContent: 'center' },
  editLabel: {
    color: colors.text, backgroundColor: colors.surface, borderColor: colors.border,
    borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6,
    fontSize: 12, fontWeight: '700',
  },
  headingGroup: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  helpButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  helpIcon: {
    color: colors.muted, backgroundColor: colors.primarySoft, borderRadius: 10,
    fontSize: 13, fontWeight: '700', paddingHorizontal: 6, paddingVertical: 2,
  },
  helpOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#241A165C' },
  helpCard: { width: '100%', maxWidth: 360, borderRadius: 20, backgroundColor: colors.surface, padding: 20, gap: 12 },
  helpTree: { backgroundColor: colors.primarySoft, borderRadius: 14, padding: 14, gap: 6 },
  helpBranch: { marginLeft: 6, paddingLeft: 13, borderLeftWidth: 1, borderLeftColor: '#CBB57D', gap: 5 },
  helpTreeRoot: { color: colors.text, fontSize: 15, fontWeight: '800' },
  helpTreeRoom: { color: colors.text, fontSize: 14, fontWeight: '700' },
  helpTreeNode: { color: colors.muted, fontSize: 14, fontWeight: '500' },
  helpClose: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  helpCloseLabel: { color: colors.text, fontSize: 14, fontWeight: '700' },
  folderList: {
    borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
    backgroundColor: colors.surface, overflow: 'hidden',
  },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  folder: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 76,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  folderText: { flex: 1, minWidth: 0, gap: 3 },
  folderName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  preview: { flexDirection: 'row', alignItems: 'baseline', gap: 5 },
  previewNames: { flexShrink: 1 },
  previewText: { color: colors.muted, fontSize: 12 },
  previewLabel: { color: '#69511B', fontSize: 12, fontWeight: '600' },
  chevron: { color: colors.muted, fontSize: 20 },
});
