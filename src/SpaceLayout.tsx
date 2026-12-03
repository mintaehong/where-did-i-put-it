import { Link } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Keyboard, Modal, PanResponder, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { saveFolderLayout, type FolderLayoutPosition, type FolderOutline, type OutlineCorner, type listChildFolders } from './db/folders';
import FolderThumbnail from './FolderThumbnail';
import { colors, screenStyles } from './theme';

type Space = Awaited<ReturnType<typeof listChildFolders>>[number];
const tileHeight = 80;
const minTileWidth = 76;
const minTileHeight = 76;
const inset = 12;
const rowHeight = 104;
const moveActions = [
  { name: 'left', label: '왼쪽으로 옮기기', x: -16, y: 0 },
  { name: 'right', label: '오른쪽으로 옮기기', x: 16, y: 0 },
  { name: 'up', label: '위로 옮기기', x: 0, y: -16 },
  { name: 'down', label: '아래로 옮기기', x: 0, y: 16 },
];
const resizeActions = [
  { name: 'wider', label: '너비 늘리기', x: 16, y: 0 },
  { name: 'narrower', label: '너비 줄이기', x: -16, y: 0 },
  { name: 'taller', label: '높이 늘리기', x: 0, y: 16 },
  { name: 'shorter', label: '높이 줄이기', x: 0, y: -16 },
];
const clamp = (value: number, max: number) => Math.max(0, Math.min(max, value));
const fitSize = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
type OutlinePart = 'left' | 'right' | 'top' | 'bottom' | OutlineCorner;
const corners = [
  { id: 'topLeft', left: true, top: true, label: '왼쪽 위 모서리', icon: '↘' },
  { id: 'topRight', left: false, top: true, label: '오른쪽 위 모서리', icon: '↙' },
  { id: 'bottomLeft', left: true, top: false, label: '왼쪽 아래 모서리', icon: '↗' },
  { id: 'bottomRight', left: false, top: false, label: '오른쪽 아래 모서리', icon: '↖' },
] as const;
const walls = [
  { id: 'left', axis: 'x', side: -1, label: '왼쪽 벽', icon: '↔' },
  { id: 'right', axis: 'x', side: 1, label: '오른쪽 벽', icon: '↔' },
  { id: 'top', axis: 'y', side: -1, label: '위쪽 벽', icon: '↕' },
  { id: 'bottom', axis: 'y', side: 1, label: '아래 벽', icon: '↕' },
] as const;

function cutSize(outline: FolderOutline, corner: OutlineCorner) {
  return corner === 'bottomRight'
    ? { width: outline.cutWidth, height: outline.cutHeight }
    : outline.cuts?.[corner] ?? { width: 0, height: 0 };
}

function cornerCuts(outline: FolderOutline) {
  return corners.map((corner) => {
    const { width, height } = cutSize(outline, corner.id);
    return { ...corner, width, height, x: corner.left ? 0 : outline.width - width, y: corner.top ? 0 : outline.height - height };
  });
}

function readOutline(value?: string | null): FolderOutline | undefined {
  if (!value) return;
  try {
    const outline: FolderOutline | null = JSON.parse(value);
    if (outline && [outline.width, outline.height, outline.cutWidth, outline.cutHeight].every(Number.isFinite)) return outline;
  } catch {
    return undefined;
  }
}

export default function SpaceLayout({ folders, parentId, onSaved }: {
  folders: Space[];
  parentId: string;
  onSaved: (positions: FolderLayoutPosition[], outline?: FolderOutline) => void;
}) {
  const { width: windowWidth } = useWindowDimensions();
  const [width, setWidth] = useState<number>();
  const [draft, setDraft] = useState<FolderLayoutPosition[]>();
  const [outlineDraft, setOutlineDraft] = useState<FolderOutline>();
  const [editingOutline, setEditingOutline] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [selectedId, setSelectedId] = useState<string>();
  const [sizeInput, setSizeInput] = useState<{ width?: string; height?: string }>({});
  const [editorSize, setEditorSize] = useState<{ width: number; height: number }>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const pending = useRef(false);
  const viewportWidth = width ?? Math.max(160, windowWidth - 48);
  const savedOutline = readOutline(folders[0]?.parentOutline);
  const boardWidth = outlineDraft?.width ?? savedOutline?.width ?? viewportWidth;
  const boardInnerWidth = Math.max(1, boardWidth - inset * 2);
  const defaultTileWidth = Math.min(140, (boardWidth - 3 * inset) / 2);
  const positions = folders.map((folder, index) => ({
    id: folder.id,
    x: folder.layoutX ?? (index % 2 === 0 ? 0.05 : 0.95),
    y: folder.layoutY ?? (Math.floor(index / 2) * rowHeight + (index % 2) * 6),
    width: folder.layoutWidth ?? undefined,
    height: folder.layoutHeight ?? undefined,
  }));
  const defaultBoardHeight = Math.max(220, Math.ceil(folders.length / 2) * rowHeight + inset,
    ...positions.map(({ y, height }) => y + (height ?? tileHeight) + 2 * inset));
  const boardHeight = outlineDraft?.height ?? savedOutline?.height ?? defaultBoardHeight;
  const outline = outlineDraft ?? savedOutline ?? { width: boardWidth, height: boardHeight, cutWidth: 0, cutHeight: 0 };
  const boardInnerHeight = boardHeight - inset * 2;
  const previewScale = Math.min(1, viewportWidth / boardWidth);
  const scale = editorSize ? Math.max(0.01, Math.min(1, editorSize.width / boardWidth, editorSize.height / boardHeight)) : previewScale;

  function tileGeometry(position: FolderLayoutPosition) {
    const width = fitSize(position.width ?? defaultTileWidth, minTileWidth, boardInnerWidth);
    const height = fitSize(position.height ?? tileHeight, minTileHeight, boardInnerHeight);
    const horizontalTravel = boardInnerWidth - width;
    const verticalTravel = boardInnerHeight - height;
    return { width, height, horizontalTravel, verticalTravel, x: position.x * horizontalTravel, y: clamp(position.y, verticalTravel) };
  }

  const selected = draft?.find(({ id }) => id === selectedId);
  const selectedSize = selected && tileGeometry(selected);

  function fitsOutline(tile: { x: number; y: number; width: number; height: number }, boundary: FolderOutline) {
    const right = tile.x + tile.width + 2 * inset;
    const bottom = tile.y + tile.height + 2 * inset;
    return tile.x >= -0.01 && tile.y >= -0.01 && right <= boundary.width + 0.01 && bottom <= boundary.height + 0.01
      && cornerCuts(boundary).every((cut) => !cut.width || !cut.height || right <= cut.x || bottom <= cut.y
        || tile.x >= cut.x + cut.width || tile.y >= cut.y + cut.height);
  }

  function changeOutline(part: OutlinePart, dx: number, dy: number) {
    if (!draft) return;
    const tiles = draft.map((position) => ({ position, ...tileGeometry(position) }));
    const minWidth = Math.max(160, ...tiles.map((tile) => tile.x + tile.width + 2 * inset));
    const minHeight = Math.max(160, ...tiles.map((tile) => tile.y + tile.height + 2 * inset));
    const next = { ...outline };
    let shiftX = 0;
    let shiftY = 0;
    if (part === 'left') {
      const limit = Math.min(boardWidth - 160, ...tiles.map(({ x }) => x));
      shiftX = fitSize(dx, Math.min(0, boardWidth - 1200), limit);
      next.width -= shiftX;
    }
    if (part === 'top') {
      const limit = Math.min(boardHeight - 160, ...tiles.map(({ y }) => y));
      shiftY = fitSize(dy, Math.min(0, boardHeight - 1800), limit);
      next.height -= shiftY;
    }
    if (part === 'right') next.width = fitSize(boardWidth + dx, minWidth, Math.max(1200, boardWidth));
    if (part === 'bottom') next.height = fitSize(boardHeight + dy, minHeight, Math.max(1800, boardHeight));
    const corner = corners.find(({ id }) => id === part);
    if (corner) {
      const previous = cutSize(outline, corner.id);
      const width = clamp(previous.width + dx * (corner.left ? 1 : -1), Math.max(previous.width, next.width / 2 - 20));
      const height = clamp(previous.height + dy * (corner.top ? 1 : -1), Math.max(previous.height, next.height / 2 - 20));
      if (corner.id === 'bottomRight') {
        next.cutWidth = width;
        next.cutHeight = height;
      } else next.cuts = { ...next.cuts, [corner.id]: { width, height } };
    }
    const cutouts = cornerCuts(next);
    const canApply = cutouts.every((cut) => cut.width < next.width && cut.height < next.height)
      && tiles.every((tile) => fitsOutline({ ...tile, x: tile.x - shiftX, y: tile.y - shiftY }, next));
    setBlocked(!canApply);
    if (!canApply) return;
    setDraft(tiles.map(({ position, x, y, width, height }) => {
      const travel = next.width - 2 * inset - width;
      return { ...position, x: travel > 0 ? clamp((x - shiftX) / travel, 1) : 0, y: Math.max(0, y - shiftY), width, height };
    }));
    setOutlineDraft(next);
  }

  function resizeTile(position: FolderLayoutPosition, requestedWidth: number, requestedHeight: number) {
    const tile = tileGeometry(position);
    const width = fitSize(requestedWidth, minTileWidth, boardInnerWidth - tile.x);
    const height = fitSize(requestedHeight, minTileHeight, boardInnerHeight - tile.y);
    const travel = boardInnerWidth - width;
    const updated = { ...position, x: travel > 0 ? clamp(tile.x / travel, 1) : 0, width, height };
    return fitsOutline(tileGeometry(updated), outline) ? updated : position;
  }

  function withTypedSize(layout: FolderLayoutPosition[]) {
    if (!sizeInput.width && !sizeInput.height) return layout;
    return layout.map((position) => {
      if (position.id !== selectedId) return position;
      const tile = tileGeometry(position);
      return resizeTile(position, sizeInput.width ? Number(sizeInput.width) : tile.width,
        sizeInput.height ? Number(sizeInput.height) : tile.height);
    });
  }

  function applyTypedSize() {
    setDraft((current) => current && withTypedSize(current));
    setSizeInput({});
  }

  function selectTile(id: string) {
    Keyboard.dismiss();
    if (id === selectedId) return;
    applyTypedSize();
    setSelectedId(id);
  }

  function updateTile(id: string, dx: number, dy: number, resize = false) {
    setDraft((current) => current?.map((position) => {
      if (position.id !== id) return position;
      const tile = tileGeometry(position);
      if (resize) return resizeTile(position, tile.width + dx, tile.height + dy);
      const updated = {
        ...position,
        x: tile.horizontalTravel ? clamp((tile.x + dx) / tile.horizontalTravel, 1) : position.x,
        y: clamp(tile.y + dy, tile.verticalTravel),
      };
      return fitsOutline(tileGeometry(updated), outline) ? updated : position;
    }));
  }

  async function finish() {
    if (!draft || pending.current) return;
    pending.current = true;
    setSaving(true);
    setError(false);
    try {
      const updated = withTypedSize(draft);
      if (outlineDraft) await saveFolderLayout(parentId, updated, outlineDraft);
      else await saveFolderLayout(parentId, updated);
      Keyboard.dismiss();
      onSaved(updated, outlineDraft);
      setDraft(undefined);
      setOutlineDraft(undefined);
    } catch {
      setError(true);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  function cancel() {
    if (pending.current) return;
    Keyboard.dismiss();
    setDraft(undefined);
    setOutlineDraft(undefined);
    setError(false);
  }

  function renderBoard(layout: FolderLayoutPosition[], editing: boolean) {
    const boardScale = editing ? scale : previewScale;
    const cuts = cornerCuts(outline);
    return (
      <View accessibilityElementsHidden={!editing && Boolean(draft)}
        importantForAccessibility={!editing && draft ? 'no-hide-descendants' : 'auto'}
        style={[styles.board, {
          position: 'absolute', top: 0, left: 0, width: boardWidth, height: boardHeight,
          transformOrigin: 'top left', transform: [{ scale: boardScale }],
        }]}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {Array.from({ length: Math.ceil(boardWidth / 20) }, (_, index) =>
            <View key={index} style={[styles.verticalLine, { left: index * 20 }]} />)}
          {Array.from({ length: Math.ceil(boardHeight / 20) }, (_, index) =>
            <View key={index} style={[styles.horizontalLine, { top: index * 20 }]} />)}
        </View>
        {folders.map((folder) => {
          const position = layout.find(({ id }) => id === folder.id);
          if (!position) return null;
          return <SpaceTile key={folder.id} folder={folder} {...tileGeometry(position)} selected={editing && folder.id === selectedId}
            editing={editing} saving={saving || editingOutline} scale={boardScale}
            onSelect={() => selectTile(folder.id)}
            onMove={(dx, dy) => updateTile(folder.id, dx, dy)}
            onResize={(dx, dy) => updateTile(folder.id, dx, dy, true)} />;
        })}
        {cuts.map((cut) => cut.width > 0 && cut.height > 0 && (
          <View key={cut.id} pointerEvents="none" style={[styles.cut, {
            width: cut.width, height: cut.height,
            ...(cut.left ? { left: -2, borderRightWidth: 2 } : { right: -2, borderLeftWidth: 2 }),
            ...(cut.top ? { top: -2, borderBottomWidth: 2 } : { bottom: -2, borderTopWidth: 2 }),
          }]} />
        ))}
        {editing && editingOutline && (
          <>
            {walls.map(({ id, axis, side, label, icon }) => (
              <OutlineGrip key={id} part={id} label={label} icon={icon} scale={scale} saving={saving}
                x={axis === 'x' ? (side < 0 ? 22 : boardWidth - 22) : boardWidth / 2}
                y={axis === 'y' ? (side < 0 ? 22 : boardHeight - 22) : boardHeight / 2}
                stepX={axis === 'x' ? 20 * side : 0} stepY={axis === 'y' ? 20 * side : 0}
                onDrop={changeOutline} />
            ))}
            {cuts.map((cut) => (
              <OutlineGrip key={cut.id} part={cut.id} label={cut.label} icon={cut.icon} scale={scale} saving={saving}
                x={fitSize(cut.left ? cut.width : boardWidth - cut.width, 22, boardWidth - 22)}
                y={fitSize(cut.top ? cut.height : boardHeight - cut.height, 22, boardHeight - 22)}
                stepX={cut.left ? 20 : -20} stepY={cut.top ? 20 : -20} corner onDrop={changeOutline} />
            ))}
          </>
        )}
      </View>
    );
  }

  return (
    <View style={styles.section}>
      <View style={styles.toolbar}>
        <Text accessibilityRole="header" style={screenStyles.sectionHeading}>배치도</Text>
        <Pressable accessibilityRole="button" onPress={() => {
          setSizeInput({});
          setSelectedId(positions[0]?.id);
          setEditingOutline(false);
          setBlocked(false);
          setDraft(positions);
        }} style={styles.edit}>
          <Text style={styles.label}>배치 편집</Text>
        </Pressable>
      </View>
      <View onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)} style={{ height: boardHeight * previewScale }}>
        {renderBoard(positions, false)}
      </View>
      {draft && (
        <Modal animationType="fade" presentationStyle="fullScreen" onRequestClose={cancel}>
          <SafeAreaView style={styles.editor} accessibilityViewIsModal>
            <Text accessibilityRole="header" style={[screenStyles.sectionHeading, styles.editorTitle]}>배치 편집</Text>
            <View style={styles.editorModeSwitch}>
              {([{ label: '공간 편집', outline: false }, { label: '외곽 편집', outline: true }] as const).map(({ label, outline }) => (
                <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: editingOutline === outline }}
                  disabled={saving} onPress={() => {
                    if (editingOutline === outline) return;
                    applyTypedSize();
                    Keyboard.dismiss();
                    setBlocked(false);
                    setEditingOutline(outline);
                  }} style={[styles.editorMode, editingOutline === outline && styles.done]}>
                  <Text style={styles.label}>{label}</Text>
                </Pressable>
              ))}
            </View>
            {editingOutline && <Text style={styles.label}>벽과 모서리를 끌어 외곽을 바꿔보세요.</Text>}
            {!editingOutline && selectedSize && (
              <View style={styles.sizeControls}>
                <Text numberOfLines={1} style={styles.selectedName}>{folders.find(({ id }) => id === selectedId)?.name}</Text>
                {([{ key: 'width', label: '너비' }, { key: 'height', label: '높이' }] as const).map(({ key, label }) => (
                  <View key={key} style={styles.sizeField}>
                    <Text style={styles.label}>{label}</Text>
                    <TextInput accessibilityLabel={label} keyboardType="number-pad" returnKeyType="done"
                      editable={!saving} maxLength={4} value={sizeInput[key] ?? String(Math.round(selectedSize[key]))}
                      onChangeText={(value) => setSizeInput((current) => ({ ...current, [key]: value.replace(/[^0-9]/g, '') }))}
                      onEndEditing={applyTypedSize} onSubmitEditing={Keyboard.dismiss} style={styles.sizeInput} />
                  </View>
                ))}
              </View>
            )}
            <View style={styles.editorCanvas} onLayout={({ nativeEvent }) => setEditorSize(nativeEvent.layout)}>
              <View style={{ width: boardWidth * scale, height: boardHeight * scale }}>
                {renderBoard(draft, true)}
              </View>
            </View>
            {error && <Text accessibilityRole="alert" style={screenStyles.body}>배치를 저장하지 못했어요. 다시 시도해 주세요.</Text>}
            {blocked && <Text accessibilityRole="alert" style={screenStyles.body}>벽과 겹치는 공간을 먼저 옮겨 주세요.</Text>}
            <View style={styles.editorFooter}>
              <Pressable accessibilityRole="button" disabled={saving} onPress={finish} style={[styles.edit, styles.done]}>
                <Text style={styles.label}>{saving ? '저장 중' : '완료'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={saving} onPress={cancel} style={styles.edit}>
                <Text style={styles.label}>취소</Text>
              </Pressable>
            </View>
          </SafeAreaView>
        </Modal>
      )}
    </View>
  );
}

function useTileDrag(enabled: boolean, scale: number, onSelect: () => void, onDrop: (dx: number, dy: number) => void) {
  const [offset, setOffset] = useState<{ x: number; y: number }>();
  const dragOptions = useRef({ enabled, scale, onSelect, onDrop });
  dragOptions.current = { enabled, scale, onSelect, onDrop };
  const drag = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => dragOptions.current.enabled,
    onPanResponderGrant: () => { dragOptions.current.onSelect(); setOffset({ x: 0, y: 0 }); },
    onPanResponderMove: (_, { dx, dy }) => setOffset({ x: dx / dragOptions.current.scale, y: dy / dragOptions.current.scale }),
    onPanResponderRelease: (_, { dx, dy }) => {
      const current = dragOptions.current;
      if (current.enabled && (dx || dy)) current.onDrop(dx / current.scale, dy / current.scale);
      setOffset(undefined);
    },
    onPanResponderTerminate: () => setOffset(undefined),
    onPanResponderTerminationRequest: () => false,
  }), []);
  return { offset, handlers: drag.panHandlers };
}

function OutlineGrip({ part, label, icon, x, y, stepX, stepY, scale, saving, corner = false, onDrop }: {
  part: OutlinePart; x: number; y: number; scale: number; saving: boolean;
  label: string; icon: string; stepX: number; stepY: number; corner?: boolean;
  onDrop: (part: OutlinePart, dx: number, dy: number) => void;
}) {
  const drag = useTileDrag(!saving, scale, () => {}, (dx, dy) => onDrop(part, dx, dy));
  return (
    <View {...drag.handlers} accessible accessibilityLabel={label}
      accessibilityActions={[{ name: 'increment', label: corner ? '모서리 들이기' : '벽 늘리기' },
        { name: 'decrement', label: corner ? '모서리 펴기' : '벽 줄이기' }]}
      onAccessibilityAction={({ nativeEvent }) => {
        if (saving) return;
        const direction = nativeEvent.actionName === 'increment' ? 1 : -1;
        onDrop(part, stepX * direction, stepY * direction);
      }}
      style={[styles.outlineGrip, {
        left: x - 22 + (drag.offset?.x ?? 0), top: y - 22 + (drag.offset?.y ?? 0),
      }]}>
      <View pointerEvents="none" style={styles.outlineKnob}>
        <Text style={styles.label}>{icon}</Text>
      </View>
    </View>
  );
}

function SpaceTile({ folder, width, height, x, y, horizontalTravel, verticalTravel, editing, selected, saving, scale, onSelect, onMove, onResize }: {
  folder: Space; width: number; height: number; x: number; y: number; horizontalTravel: number; verticalTravel: number;
  editing: boolean; selected: boolean; saving: boolean; scale: number; onSelect: () => void; onMove: (dx: number, dy: number) => void;
  onResize: (dx: number, dy: number) => void;
}) {
  const drag = useTileDrag(editing && !saving, scale, onSelect, onMove);
  const resize = useTileDrag(editing && !saving, scale, onSelect, onResize);
  const liveWidth = fitSize(width + (resize.offset?.x ?? 0), minTileWidth, width + horizontalTravel - x);
  const liveHeight = fitSize(height + (resize.offset?.y ?? 0), minTileHeight, height + verticalTravel - y);
  const face = (
    <>
      {editing ? (
        <View style={styles.smallThumbnail}>
          <View style={styles.scaledThumbnail}><FolderThumbnail name={folder.name} coverPath={folder.coverPath} /></View>
        </View>
      ) : <FolderThumbnail name={folder.name} coverPath={folder.coverPath} />}
      <Text numberOfLines={editing ? 1 : 2} style={styles.name}>{folder.name}</Text>
      {editing && <Text numberOfLines={1} style={styles.dimensions}>{Math.round(liveWidth)} × {Math.round(liveHeight)}</Text>}
    </>
  );
  return (
    <View style={[styles.tilePosition, {
      width: liveWidth,
      height: liveHeight,
      left: inset + clamp(x + (drag.offset?.x ?? 0), horizontalTravel),
      top: inset + clamp(y + (drag.offset?.y ?? 0), verticalTravel),
    }, (drag.offset || resize.offset) && styles.dragging]}>
      {editing ? (
        <>
        <View {...drag.handlers} accessible accessibilityLabel={folder.name}
          accessibilityState={{ selected }}
          accessibilityValue={{ text: `너비 ${Math.round(liveWidth)}, 높이 ${Math.round(liveHeight)}` }}
          accessibilityActions={[{ name: 'activate', label: '크기 입력하기' }, ...moveActions, ...resizeActions]}
          onAccessibilityAction={({ nativeEvent }) => {
            if (saving) return;
            if (nativeEvent.actionName === 'activate') onSelect();
            const direction = moveActions.find(({ name }) => name === nativeEvent.actionName);
            if (direction) onMove(direction.x, direction.y);
            const size = resizeActions.find(({ name }) => name === nativeEvent.actionName);
            if (size) onResize(size.x, size.y);
          }} style={[styles.tile, styles.editableTile, selected && styles.selectedTile]}>
          {face}
        </View>
        <View {...resize.handlers} style={styles.resizeTarget}>
          <View pointerEvents="none" style={styles.resizeGrip} />
        </View>
        </>
      ) : (
        <Link href={{ pathname: '/folder/[id]', params: { id: folder.id } }} push asChild>
          <Pressable accessibilityRole="link" accessibilityLabel={folder.name} style={styles.tile}>
            {face}
          </Pressable>
        </Link>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  toolbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  editor: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 16, gap: 12 },
  editorTitle: { textAlign: 'center', paddingVertical: 12 },
  editorFooter: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, paddingBottom: 8 },
  editorCanvas: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  sizeControls: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 12 },
  selectedName: { flex: 1, color: colors.text, fontWeight: '700' },
  sizeField: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sizeInput: { minWidth: 48, minHeight: 44, textAlign: 'center', color: colors.text, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 8 },
  edit: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 10 },
  done: { backgroundColor: colors.primary },
  label: { color: colors.text, fontWeight: '700', fontSize: 14 },
  board: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.border, borderRadius: 16, overflow: 'hidden' },
  editorModeSwitch: { flexDirection: 'row', gap: 4, padding: 4, borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.surface },
  editorMode: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  outlineGrip: { position: 'absolute', width: 44, height: 44, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  outlineKnob: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, borderWidth: 1, borderColor: colors.muted },
  cut: { position: 'absolute', backgroundColor: colors.background, borderColor: colors.border, zIndex: 1 },
  verticalLine: { position: 'absolute', width: StyleSheet.hairlineWidth, top: 0, bottom: 0, backgroundColor: colors.border },
  horizontalLine: { position: 'absolute', height: StyleSheet.hairlineWidth, left: 0, right: 0, backgroundColor: colors.border },
  tilePosition: { position: 'absolute' },
  dragging: { zIndex: 1 },
  tile: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 5, gap: 2, borderRadius: 11, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.primarySoft },
  resizeTarget: { position: 'absolute', right: 0, bottom: 0, width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'flex-end', padding: 4 },
  resizeGrip: { width: 13, height: 13, borderBottomWidth: 2, borderRightWidth: 2, borderColor: colors.text, borderBottomRightRadius: 3 },
  editableTile: { borderStyle: 'dashed', borderColor: colors.muted },
  selectedTile: { backgroundColor: colors.primary },
  name: { color: colors.text, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  smallThumbnail: { height: 32, justifyContent: 'center' },
  scaledThumbnail: { transform: [{ scale: 0.67 }] },
  dimensions: { color: colors.muted, fontSize: 11, fontVariant: ['tabular-nums'] },
});
