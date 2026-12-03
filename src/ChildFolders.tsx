import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Button, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { listChildFolders } from './db/folders';
import FolderThumbnail from './FolderThumbnail';
import FolderCoverSheet from './FolderCoverSheet';
import SpaceLayout from './SpaceLayout';
import { colors, screenStyles } from './theme';

type FolderList =
  | { status: 'loading' | 'error' }
  | { status: 'ready'; folders: Awaited<ReturnType<typeof listChildFolders>> };

export default function ChildFolders({ parentId, onCountChange }: { parentId: string; onCountChange: (count?: number) => void }) {
  const [result, setResult] = useState<FolderList>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [adding, setAdding] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [view, setView] = useState<'list' | 'layout'>('list');

  useFocusEffect(useCallback(() => {
    let active = true;
    listChildFolders(parentId).then(
      (folders) => {
        if (active) {
          setResult({ status: 'ready', folders });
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
    return <ActivityIndicator accessibilityLabel="보관 장소 불러오는 중" />;
  }
  if (result.status === 'error') {
    return (
      <>
        <Text style={screenStyles.body}>보관 장소를 불러오지 못했어요.</Text>
        <Button title="다시 시도" onPress={() => {
          setResult({ status: 'loading' });
          setAttempt((previous) => previous + 1);
        }} />
      </>
    );
  }
  const folders = result.status === 'ready' ? result.folders : [];
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <View style={styles.headingGroup}>
          <Text accessibilityRole="header" style={screenStyles.sectionHeading}>보관 공간</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="보관 공간 도움말"
            accessibilityState={{ expanded: showHelp }}
            onPress={() => setShowHelp(true)}
            style={styles.helpButton}
          >
            <Text style={styles.helpIcon}>?</Text>
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="공간 추가"
          onPress={() => setAdding(true)}
          style={({ pressed }) => [styles.addButton, pressed && styles.addButtonPressed]}
        >
          <Text style={styles.addLabel}>＋ 공간 추가</Text>
        </Pressable>
      </View>
      <Modal visible={showHelp} transparent animationType="fade" onRequestClose={() => setShowHelp(false)}>
        <View style={styles.helpOverlay}>
          <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={() => setShowHelp(false)} />
          <View accessibilityViewIsModal style={styles.helpCard}>
            <Text accessibilityRole="header" style={screenStyles.sectionHeading}>보관 공간</Text>
            <Text style={screenStyles.body}>
              공간마다 안쪽 공간을 여러 개 만들 수 있어요.
            </Text>
            <View
              accessible
              accessibilityLabel="우리 집 안에 내방. 내방 안에 책상, 서랍, 장롱. 서랍 안에 상자."
              style={styles.helpTree}
            >
              <Text style={styles.helpTreeRoot}>우리 집</Text>
              <View style={styles.helpBranch}>
                <Text style={styles.helpTreeRoom}>내방</Text>
                <View style={styles.helpBranch}>
                  <Text style={styles.helpTreeNode}>책상</Text>
                  <Text style={styles.helpTreeNode}>서랍</Text>
                  <View style={styles.helpBranch}>
                    <Text style={styles.helpTreeNode}>상자</Text>
                  </View>
                  <Text style={styles.helpTreeNode}>장롱</Text>
                </View>
              </View>
            </View>
            <Pressable accessibilityRole="button" onPress={() => setShowHelp(false)} style={styles.helpClose}>
              <Text style={styles.helpCloseLabel}>닫기</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      {folders.length === 0 && (
        <Text style={screenStyles.body}>아직 이곳에 등록된 보관 장소가 없어요.</Text>
      )}
      {folders.length > 0 && (
        <View style={styles.viewSwitch}>
          {([{ id: 'list', label: '목록' }, { id: 'layout', label: '배치도' }] as const).map(({ id, label }) => (
            <Pressable key={id} accessibilityRole="button" accessibilityLabel={`보관 공간 ${label} 보기`}
              accessibilityState={{ selected: view === id }} onPress={() => setView(id)}
              style={[styles.viewChoice, view === id && styles.selectedView]}>
              <Text style={styles.viewLabel}>{label}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {folders.length > 0 && view === 'layout' && (
        <SpaceLayout folders={folders} parentId={parentId} onSaved={(positions, outline) => {
          const byId = new Map(positions.map((position) => [position.id, position]));
          setResult((current) => current.status === 'ready' ? {
            status: 'ready',
            folders: current.folders.map((folder) => {
              const position = byId.get(folder.id);
              return position ? {
                ...folder, layoutX: position.x, layoutY: position.y, layoutWidth: position.width, layoutHeight: position.height,
                parentOutline: outline ? JSON.stringify(outline) : folder.parentOutline,
              } : folder;
            }),
          } : current);
        }} />
      )}
      {folders.length > 0 && view === 'list' && <View style={styles.folderList}>{folders.map((folder, index) => {
        const preview = [folder.firstChildName, folder.secondChildName].filter(Boolean).join(' · ');
        const extraCount = (folder.childCount ?? 0) - 2;
        const items = [folder.firstItemName, folder.secondItemName].filter(Boolean).join(' · ');
        const extraItems = (folder.itemCount ?? 0) - 2;
        const hint = [
          preview && `하위 위치: ${preview}${extraCount > 0 ? ` 외 ${extraCount}곳` : ''}`,
          items && `보관 물건: ${items}${extraItems > 0 ? ` 외 ${extraItems}개` : ''}`,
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
                  <Text style={styles.folderName}>{folder.name}</Text>
                  {preview !== '' && (
                    <View style={styles.preview}>
                      <Text style={styles.previewLabel}>하위 위치</Text>
                      <Text numberOfLines={1} style={[styles.previewText, styles.previewNames]}>{preview}</Text>
                      {extraCount > 0 && <Text style={styles.previewText}>외 {extraCount}곳</Text>}
                    </View>
                  )}
                  {items !== '' && (
                    <View style={styles.preview}>
                      <Text style={styles.previewLabel}>보관 물건</Text>
                      <Text numberOfLines={1} style={[styles.previewText, styles.previewNames]}>{items}</Text>
                      {extraItems > 0 && <Text style={styles.previewText}>외 {extraItems}개</Text>}
                    </View>
                  )}
                </View>
                <Text accessible={false} style={styles.chevron}>›</Text>
              </View>
            </Pressable>
          </Link>
        );
      })}</View>}
      {adding && (
        <FolderCoverSheet
          parentId={parentId}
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
    gap: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    columnGap: 8,
  },
  addButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: 8,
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
  addButtonPressed: {
    backgroundColor: colors.primarySoft,
  },
  addLabel: {
    color: '#69511B',
    fontSize: 14,
    fontWeight: '700',
  },
  folderList: {
    borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
    backgroundColor: colors.surface, overflow: 'hidden',
  },
  viewSwitch: { alignSelf: 'flex-end', flexDirection: 'row', padding: 3, gap: 3, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  viewChoice: { minHeight: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  selectedView: { backgroundColor: colors.primarySoft },
  viewLabel: { color: colors.text, fontSize: 13, fontWeight: '600' },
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
