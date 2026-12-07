import { useAppLanguage } from "./AppLanguage";
import { Link } from 'expo-router';
import { memo, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { saveFolderLayouts, type FloorLayoutChange, type FloorLayoutDeletion, type FolderFloor, type FolderLayoutPosition, type FolderOutline, type OutlineCorner, type listChildFolders } from './db/folders';
import DeleteConfirmation from './DeleteConfirmation';
import FolderThumbnail from './FolderThumbnail';
import LayoutFloorPicker from './LayoutFloorPicker';
import { colors, screenStyles } from './theme';

const LayoutThumbnail = memo(FolderThumbnail);
type Space = Awaited<ReturnType<typeof listChildFolders>>[number];
const tileHeight = 80;
const minTileWidth = 76;
const minTileHeight = 76;
const inset = 12;
const rowHeight = 104;
const maxBoardWidth = 1200;
const minZoom = 0.45;
const gripTouchSize = 44;
const gripKnobSize = 16;
const gripGutter = gripTouchSize / 2;
const maxSharedPreviewHeight = 320;
const moveActions = [
  { name: 'left', label: "move_left", x: -16, y: 0 },
  { name: 'right', label: "move_right", x: 16, y: 0 },
  { name: 'up', label: "move_up", x: 0, y: -16 },
  { name: 'down', label: "move_down", x: 0, y: 16 },
] as const;
const resizeActions = [
  { name: 'wider', label: "increase_width", x: 16, y: 0 },
  { name: 'narrower', label: "decrease_width", x: -16, y: 0 },
  { name: 'taller', label: "increase_height", x: 0, y: 16 },
  { name: 'shorter', label: "decrease_height", x: 0, y: -16 },
] as const;
const clamp = (value: number, max: number) => Math.max(0, Math.min(max, value));
const fitSize = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

type OutlinePart = 'left' | 'right' | 'top' | 'bottom' | OutlineCorner;
type LayoutSelection = { folderId: string; part?: never } | { part: OutlinePart; folderId?: never };
type TileBounds = { x: number; y: number; width: number; height: number };
type OutlineTile = TileBounds & { position: FolderLayoutPosition };
type OutlineUpdate = { outline: FolderOutline; shiftX: number; shiftY: number };
type OutlineGuideHandle = { show: (part: OutlinePart, update: OutlineUpdate) => void; clear: () => void };
type OutlineDrag = {
  part: OutlinePart; outline: FolderOutline; scale: number; applied?: OutlineUpdate;
  tiles: OutlineTile[];
  limits: ReturnType<typeof outlineLimits>;
};
const corners = [
  { id: 'topLeft', left: true, top: true, label: "top_left_corner" },
  { id: 'topRight', left: false, top: true, label: "top_right_corner" },
  { id: 'bottomLeft', left: true, top: false, label: "bottom_left_corner" },
  { id: 'bottomRight', left: false, top: false, label: "bottom_right_corner" },
] as const;
const walls = [
  { id: 'left', axis: 'x', side: -1, label: "left_wall" },
  { id: 'right', axis: 'x', side: 1, label: "right_wall" },
  { id: 'top', axis: 'y', side: -1, label: "top_wall" },
  { id: 'bottom', axis: 'y', side: 1, label: "bottom_wall" },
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

function wallSpan(cuts: ReturnType<typeof cornerCuts>, axis: 'x' | 'y', side: -1 | 1, length: number) {
  const vertical = axis === 'x';
  const adjacent = cuts.filter((cut) => cut.width && cut.height && (vertical ? cut.left : cut.top) === (side < 0));
  const first = adjacent.find((cut) => vertical ? cut.top : cut.left);
  const last = adjacent.find((cut) => vertical ? !cut.top : !cut.left);
  const start = (vertical ? first?.height : first?.width) ?? 0;
  const end = length - ((vertical ? last?.height : last?.width) ?? 0);
  return { start, end };
}

function setCornerCut(outline: FolderOutline, corner: OutlineCorner, width: number, height: number) {
  if (corner === 'bottomRight') {
    outline.cutWidth = width;
    outline.cutHeight = height;
  } else {
    outline.cuts = { ...outline.cuts, [corner]: { width, height } };
  }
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

function positionsForFloor(folders: Space[]) {
  return folders.map((folder, index) => ({
    id: folder.id,
    x: folder.layoutX ?? (index % 2 === 0 ? 0.05 : 0.95),
    y: folder.layoutY ?? (Math.floor(index / 2) * rowHeight + (index % 2) * 6),
    width: folder.layoutWidth ?? undefined,
    height: folder.layoutHeight ?? undefined,
  }));
}

function defaultOutline(positions: FolderLayoutPosition[], width: number): FolderOutline {
  const height = Math.max(220, Math.ceil(positions.length / 2) * rowHeight + inset,
    ...positions.map(({ y, height }) => y + (height ?? tileHeight) + 2 * inset));
  return { width, height, cutWidth: 0, cutHeight: 0 };
}

function outlineLimits(tiles: TileBounds[]) {
  let minWidth = 160;
  let minHeight = 160;
  let leftmost = Infinity;
  let topmost = Infinity;
  for (const { x, y, width, height } of tiles) {
    minWidth = Math.max(minWidth, x + width + 2 * inset);
    minHeight = Math.max(minHeight, y + height + 2 * inset);
    leftmost = Math.min(leftmost, x);
    topmost = Math.min(topmost, y);
  }
  return { minWidth, minHeight, leftmost, topmost };
}

export default function SpaceLayout({ folders: allFolders, floors, parentId, previewFloor, editing, onClose, onSaved }: {
  folders: Space[];
  floors: FolderFloor[];
  parentId: string;
  previewFloor: number;
  editing: boolean;
  onClose: () => void;
  onSaved: (layouts: FloorLayoutChange[], newFloors: number[], selected: number, deletions: FloorLayoutDeletion[], renumbered?: Map<number, number>) => void;
}) {
  const { t } = useAppLanguage();
  const { width: windowWidth } = useWindowDimensions();
  const [width, setWidth] = useState<number>();
  const [previewZoom, setPreviewZoom] = useState(1);
  const [draft, setDraft] = useState<FolderLayoutPosition[]>();
  const [outlineDraft, setOutlineDraft] = useState<FolderOutline>();
  const outlineGuide = useRef<OutlineGuideHandle>(null);
  const [editorFloor, setEditorFloor] = useState<number>();
  const [newFloors, setNewFloors] = useState<number[]>([]);
  const [deletions, setDeletions] = useState<FloorLayoutDeletion[]>([]);
  const [confirmFloorDelete, setConfirmFloorDelete] = useState(false);
  const [movedFloors, setMovedFloors] = useState(new Map<string, number>());
  const [moveError, setMoveError] = useState(false);
  const floorDrafts = useRef(new Map<number, FloorLayoutChange>());
  const initialDraft = useRef<FolderLayoutPosition[] | undefined>(undefined);
  const [blocked, setBlocked] = useState(false);
  const [draggingOutline, setDraggingOutline] = useState(false);
  const [zoom, setZoom] = useState(1);
  const outlineDrag = useRef<OutlineDrag | null>(null);
  const [selection, setSelection] = useState<LayoutSelection>();
  const [editorSize, setEditorSize] = useState<{ width: number; height: number }>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const pending = useRef(false);
  const floorNumber = editorFloor ?? previewFloor;
  const floorNumbers = [1, ...floors.filter(({ number }) => number !== 1).map(({ number }) => number), ...newFloors]
    .filter((number) => !deletions.some(({ floorNumber }) => floorNumber === number));
  const displayedNumbers = deletions.length ? new Map(floorNumbers.map((number, index) => [number, index + 1])) : undefined;
  const displayedFloor = displayedNumbers?.get(floorNumber) ?? floorNumber;
  const folders = useMemo(() => allFolders.filter((folder) => (movedFloors.get(folder.id) ?? folder.floorNumber ?? 1) === floorNumber),
    [allFolders, floorNumber, movedFloors]);
  const viewportWidth = width ?? Math.max(160, windowWidth - 48);
  const preview = useMemo(() => {
    const savedFloors = floors.length ? floors : [{ number: 1, outline: null }];
    let widest = 1;
    let tallest = 1;
    for (const floor of savedFloors) {
      const boundary = readOutline(floor.outline) ?? defaultOutline(
        positionsForFloor(allFolders.filter((folder) => (folder.floorNumber ?? 1) === floor.number)), viewportWidth,
      );
      widest = Math.max(widest, boundary.width);
      tallest = Math.max(tallest, boundary.height);
    }
    const shared = savedFloors.length > 1;
    const scale = Math.min(1, viewportWidth / widest, shared ? maxSharedPreviewHeight / tallest : 1);
    return { scale, height: shared ? Math.max(220, tallest * scale) : tallest * scale, shared };
  }, [allFolders, floors, viewportWidth]);
  const savedOutlineJson = floors.find(({ number }) => number === floorNumber)?.outline;
  const savedOutline = useMemo(() => readOutline(savedOutlineJson), [savedOutlineJson]);
  const positions = useMemo(() => positionsForFloor(folders), [folders]);
  const layoutPositions = draft ?? positions;
  const positionsById = useMemo(() => new Map(layoutPositions.map((position) => [position.id, position])), [layoutPositions]);
  const outline = outlineDraft ?? savedOutline ?? defaultOutline(positions, viewportWidth);
  const boardWidth = outline.width;
  const boardInnerWidth = Math.max(1, boardWidth - inset * 2);
  const boardHeight = outline.height;
  const boardInnerHeight = boardHeight - inset * 2;
  const maxPreviewZoom = Math.max(3, Math.ceil(1 / preview.scale));
  const previewZoomFactor = Math.min(previewZoom, maxPreviewZoom);
  const previewScale = preview.scale * previewZoomFactor;
  const previewContentWidth = Math.max(viewportWidth, boardWidth * previewScale);
  const previewContentHeight = Math.max(preview.height, boardHeight * previewScale);
  const fitScale = Math.max(0.01, Math.min(1,
    ((editorSize?.width ?? viewportWidth) - gripGutter * 2) / boardWidth,
    editorSize ? (editorSize.height - gripGutter * 2) / boardHeight : 1));
  const scale = fitScale * zoom;
  const activeDrag = draggingOutline ? outlineDrag.current : null;
  const editorScale = activeDrag?.scale ?? scale;
  const selectedFolder = folders.find((folder) => folder.id === selection?.folderId);

  useEffect(() => {
    if (!editing || draft) return;
    initialDraft.current = positions;
    setEditorFloor(previewFloor);
    setSelection(positions[0] ? { folderId: positions[0].id } : undefined);
    setBlocked(false);
    setZoom(1);
    setDraft(positions);
  }, [editing, draft, positions, previewFloor]);

  function rememberFloor() {
    if (draft && (draft !== initialDraft.current || outlineDraft)) {
      floorDrafts.current.set(floorNumber, { floorNumber, positions: draft, outline: outlineDraft });
    }
  }

  function selectFloor(number: number) {
    if (number === floorNumber || pending.current || outlineDrag.current) return;
    rememberFloor();
    openFloor(number);
  }

  function openFloor(number: number, selectedId?: string) {
    const base = positionsForFloor(allFolders.filter((folder) => (folder.floorNumber ?? 1) === number));
    const saved = floorDrafts.current.get(number);
    const nextDraft = saved?.positions ?? base;
    initialDraft.current = base;
    setEditorFloor(number);
    setDraft(nextDraft);
    setOutlineDraft(saved?.outline);
    const id = selectedId ?? nextDraft[0]?.id;
    setSelection(id ? { folderId: id } : undefined);
    setMoveError(false);
    setConfirmFloorDelete(false);
    setBlocked(false);
    setZoom(1);
  }

  function moveToFloor(number: number) {
    const position = draft?.find(({ id }) => id === selectedFolder?.id);
    if (!draft || !position || pending.current || outlineDrag.current || number === floorNumber) return;
    const saved = floorDrafts.current.get(number);
    const targetPositions = saved?.positions ?? positionsForFloor(allFolders.filter((folder) => (folder.floorNumber ?? 1) === number));
    const targetOutline = saved?.outline ?? readOutline(floors.find((floor) => floor.number === number)?.outline);
    const { width, height } = tileGeometry(position);
    const boundary = targetOutline ?? defaultOutline(targetPositions, Math.max(viewportWidth, width + 2 * inset));
    const occupied = targetPositions.map((tile) => tileGeometry(tile, boundary));
    const travelX = boundary.width - width - 2 * inset;
    const travelY = boundary.height - height - 2 * inset;
    const cuts = cornerCuts(boundary).filter((cut) => cut.width && cut.height);
    const candidateXs = [0, travelX, ...cuts.map((cut) => cut.left ? cut.width : cut.x - width - 2 * inset),
      ...occupied.map((tile) => tile.x + tile.width)];
    const candidateYs = [0, travelY, ...cuts.map((cut) => cut.top ? cut.height : cut.y - height - 2 * inset),
      ...occupied.map((tile) => tile.y + tile.height)];
    let placement: FolderLayoutPosition | undefined;
    for (const y of [...new Set(candidateYs)].sort((a, b) => a - b)) {
      const candidateOutline = targetOutline ?? { ...boundary, height: Math.max(boundary.height, y + height + 2 * inset) };
      const x = candidateXs.find((x) => fitsOutline({ x, y, width, height }, candidateOutline, cuts)
        && occupied.every((tile) => x + width <= tile.x || tile.x + tile.width <= x
          || y + height <= tile.y || tile.y + tile.height <= y));
      if (x === undefined) continue;
      placement = { id: position.id, x: travelX > 0 ? clamp(x / travelX, 1) : 0, y, width, height };
      break;
    }
    if (!placement) {
      setMoveError(true);
      return;
    }
    const destinationOutline = targetOutline ? saved?.outline : defaultOutline([...targetPositions, placement], boundary.width);
    floorDrafts.current.set(floorNumber, { floorNumber, positions: draft.filter(({ id }) => id !== position.id), outline: outlineDraft });
    floorDrafts.current.set(number, { floorNumber: number, positions: [...targetPositions, placement], outline: destinationOutline });
    setMovedFloors((current) => new Map(current).set(position.id, number));
    openFloor(number, position.id);
  }

  function addFloor() {
    if (pending.current || outlineDrag.current) return;
    const number = Math.max(...floorNumbers, ...deletions.map(({ floorNumber }) => floorNumber)) + 1;
    setNewFloors((current) => [...current, number]);
    selectFloor(number);
  }

  function deleteFloor() {
    if (floorNumber === 1 || pending.current || outlineDrag.current) return;
    if (!confirmFloorDelete) {
      setConfirmFloorDelete(true);
      return;
    }
    floorDrafts.current.delete(floorNumber);
    setDeletions((current) => [...current, { floorNumber, folderIds: folders.map(({ id }) => id) }]);
    openFloor(floorNumbers.filter((number) => number < floorNumber).at(-1) ?? 1);
  }

  function tileGeometry(position: FolderLayoutPosition, boundary = outline) {
    const innerWidth = Math.max(1, boundary.width - 2 * inset);
    const innerHeight = boundary.height - 2 * inset;
    const defaultWidth = Math.min(140, (boundary.width - 3 * inset) / 2);
    const width = fitSize(position.width ?? defaultWidth, minTileWidth, innerWidth);
    const height = fitSize(position.height ?? tileHeight, minTileHeight, innerHeight);
    const horizontalTravel = innerWidth - width;
    const verticalTravel = innerHeight - height;
    return { width, height, horizontalTravel, verticalTravel, x: position.x * horizontalTravel, y: clamp(position.y, verticalTravel) };
  }


  function fitsOutline(tile: TileBounds, boundary: FolderOutline, cuts = cornerCuts(boundary)) {
    const right = tile.x + tile.width + 2 * inset;
    const bottom = tile.y + tile.height + 2 * inset;
    return tile.x >= -0.01 && tile.y >= -0.01 && right <= boundary.width + 0.01 && bottom <= boundary.height + 0.01
      && cuts.every((cut) => !cut.width || !cut.height || right <= cut.x || bottom <= cut.y
        || tile.x >= cut.x + cut.width || tile.y >= cut.y + cut.height);
  }

  function changeOutline(part: OutlinePart, dx: number, dy: number, showPreview = true) {
    if (!draft) return;
    const gesture = outlineDrag.current;
    if (gesture && gesture.part !== part) return;
    const base = gesture?.outline ?? outline;
    const { width: baseWidth, height: baseHeight } = base;
    const tiles = gesture?.tiles ?? draft.map((position) => ({ position, ...tileGeometry(position, base) }));
    const { minWidth, minHeight, leftmost, topmost } = gesture?.limits ?? outlineLimits(tiles);
    const next = { ...base };
    let shiftX = 0;
    let shiftY = 0;
    if (part === 'left') {
      const limit = Math.min(baseWidth - 160, leftmost);
      shiftX = fitSize(dx, Math.min(0, baseWidth - maxBoardWidth), limit);
      next.width -= shiftX;
    }
    if (part === 'top') {
      const limit = Math.min(baseHeight - 160, topmost);
      shiftY = fitSize(dy, Math.min(0, baseHeight - 1800), limit);
      next.height -= shiftY;
    }
    if (part === 'right') next.width = fitSize(baseWidth + dx, minWidth, Math.max(maxBoardWidth, baseWidth));
    if (part === 'bottom') next.height = fitSize(baseHeight + dy, minHeight, Math.max(1800, baseHeight));
    const corner = corners.find(({ id }) => id === part);
    if (corner) {
      const previous = cutSize(base, corner.id);
      const width = clamp(previous.width + dx * (corner.left ? 1 : -1), Math.max(previous.width, next.width / 2 - 20));
      const height = clamp(previous.height + dy * (corner.top ? 1 : -1), Math.max(previous.height, next.height / 2 - 20));
      setCornerCut(next, corner.id, width, height);
    } else {
      for (const cut of cornerCuts(base)) {
        if (!cut.width || !cut.height) continue;
        const horizontalTrim = part === (cut.left ? 'left' : 'right') ? Math.max(0, baseWidth - next.width) : 0;
        const verticalTrim = part === (cut.top ? 'top' : 'bottom') ? Math.max(0, baseHeight - next.height) : 0;
        if (!horizontalTrim && !verticalTrim) continue;
        const width = Math.max(0, cut.width - horizontalTrim);
        const height = Math.max(0, cut.height - verticalTrim);
        setCornerCut(next, cut.id, height ? width : 0, width ? height : 0);
      }
    }
    const cutouts = cornerCuts(next);
    const applied = gesture?.applied?.outline ?? base;
    if (next.width === applied.width && next.height === applied.height && cutouts.every((cut) => {
      const previous = cutSize(applied, cut.id);
      return cut.width === previous.width && cut.height === previous.height;
    })) {
      setBlocked(false);
      return;
    }
    const canApply = cutouts.every((cut) => cut.width < next.width && cut.height < next.height)
      && tiles.every((tile) => fitsOutline({ ...tile, x: tile.x - shiftX, y: tile.y - shiftY }, next, cutouts));
    setBlocked(!canApply);
    if (!canApply) return;
    const update = { outline: next, shiftX, shiftY };
    if (gesture) {
      gesture.applied = update;
      if (showPreview) outlineGuide.current?.show(part, update);
    } else {
      applyOutline(update, tiles);
    }
  }

  function applyOutline({ outline: next, shiftX, shiftY }: OutlineUpdate, tiles: OutlineTile[]) {
    setDraft(tiles.map(({ position, x, y, width, height }) => {
      const travel = next.width - 2 * inset - width;
      return { ...position, x: travel > 0 ? clamp((x - shiftX) / travel, 1) : 0, y: Math.max(0, y - shiftY), width, height };
    }));
    setOutlineDraft(next);
  }

  function startOutlineDrag(part: OutlinePart) {
    if (!draft) return;
    setSelection({ part });
    const tiles = draft.map((position) => ({ position, ...tileGeometry(position) }));
    outlineDrag.current = { part, outline, scale, tiles, limits: outlineLimits(tiles) };
    outlineGuide.current?.show(part, { outline, shiftX: 0, shiftY: 0 });
    setDraggingOutline(true);
  }

  function finishOutlineDrag(part: OutlinePart, dx: number, dy: number) {
    const gesture = outlineDrag.current;
    if (!gesture || gesture.part !== part) return;
    if (dx || dy || gesture.applied) changeOutline(part, dx, dy, false);
    if (gesture.applied) applyOutline(gesture.applied, gesture.tiles);
    endOutlineDrag();
  }

  function cancelOutlineDrag(part: OutlinePart) {
    if (outlineDrag.current?.part !== part) return;
    setBlocked(false);
    endOutlineDrag();
  }

  function endOutlineDrag() {
    outlineDrag.current = null;
    outlineGuide.current?.clear();
    setDraggingOutline(false);
  }

  function resizeTile(position: FolderLayoutPosition, requestedWidth: number, requestedHeight: number) {
    const tile = tileGeometry(position);
    const width = fitSize(requestedWidth, minTileWidth, boardInnerWidth - tile.x);
    const height = fitSize(requestedHeight, minTileHeight, boardInnerHeight - tile.y);
    const travel = boardInnerWidth - width;
    const updated = { ...position, x: travel > 0 ? clamp(tile.x / travel, 1) : 0, width, height };
    return fitsOutline(tileGeometry(updated), outline) ? updated : position;
  }

  function updateTile(id: string, dx: number, dy: number, resize = false) {
    if (outlineDrag.current) return;
    setBlocked(false);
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
      rememberFloor();
      const layouts = [...floorDrafts.current.values()];
      const moves = allFolders.flatMap((folder) => {
        const fromFloor = folder.floorNumber ?? 1;
        const toFloor = movedFloors.get(folder.id);
        return toFloor === undefined || toFloor === fromFloor ? [] : [{ id: folder.id, fromFloor, toFloor }];
      });
      const renumbered = layouts.length || newFloors.length || deletions.length
        ? await saveFolderLayouts(parentId, layouts, newFloors, moves, deletions) : undefined;
      onSaved(layouts, newFloors, floorNumber, deletions, renumbered);
      closeEditor();
    } catch {
      setError(true);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  function closeEditor() {
    endOutlineDrag();
    floorDrafts.current.clear();
    setEditorFloor(undefined);
    setNewFloors([]);
    setDeletions([]);
    setConfirmFloorDelete(false);
    setMovedFloors(new Map());
    setMoveError(false);
    setDraft(undefined);
    setOutlineDraft(undefined);
    setError(false);
    onClose();
  }

  function cancel() {
    if (!pending.current) closeEditor();
  }

  function renderBoard(editing: boolean) {
    const boardScale = editing ? editorScale : previewScale;
    const cuts = cornerCuts(outline);
    const activePart = editing ? selection?.part : undefined;
    return (
      <View testID={editing ? 'layout-edit-board' : 'layout-preview-board'} accessibilityElementsHidden={!editing && Boolean(draft)}
        importantForAccessibility={!editing && draft ? 'no-hide-descendants' : 'auto'}
        style={{
          position: 'absolute',
          top: editing ? gripGutter : (previewContentHeight - boardHeight * boardScale) / 2,
          left: editing ? gripGutter : (previewContentWidth - boardWidth * boardScale) / 2,
          width: boardWidth, height: boardHeight,
          transformOrigin: 'top left', transform: [{ scale: boardScale }],
        }}>
        <View style={[StyleSheet.absoluteFill, styles.board, {
          borderLeftColor: activePart === 'left' ? colors.accent : colors.border,
          borderRightColor: activePart === 'right' ? colors.accent : colors.border,
          borderTopColor: activePart === 'top' ? colors.accent : colors.border,
          borderBottomColor: activePart === 'bottom' ? colors.accent : colors.border,
        }]}>
          <LayoutGrid columns={Math.ceil(boardWidth / 200) * 10} rows={Math.ceil(boardHeight / 200) * 10} />
          {folders.map((folder) => {
            const position = positionsById.get(folder.id);
            if (!position) return null;
            return <SpaceTile key={folder.id} folder={folder} {...tileGeometry(position)} selected={editing && folder.id === selection?.folderId}
              editing={editing} saving={saving || draggingOutline} scale={boardScale}
              onSelect={() => {
                if (folder.id !== selection?.folderId) setMoveError(false);
                setSelection({ folderId: folder.id });
              }}
              onMove={(dx, dy) => updateTile(folder.id, dx, dy)}
              onResize={(dx, dy) => updateTile(folder.id, dx, dy, true)} />;
          })}
          {cuts.map((cut) => cut.width > 0 && cut.height > 0 && (
            <View key={cut.id} pointerEvents="none" style={[styles.cut, {
              width: cut.width, height: cut.height,
              borderColor: activePart === cut.id ? colors.accent : colors.border,
              ...(cut.left ? { left: -2, borderRightWidth: 2 } : { right: -2, borderLeftWidth: 2 }),
              ...(cut.top ? { top: -2, borderBottomWidth: 2 } : { bottom: -2, borderTopWidth: 2 }),
            }]} />
          ))}
        </View>
        {editing && (
          <>
            <OutlineGuide ref={outlineGuide} scale={boardScale} />
            {cuts.map((cut) => activePart === cut.id && (!cut.width || !cut.height) && (
              <View key={cut.id} pointerEvents="none" style={[styles.cornerHighlight, {
                ...(cut.left ? { left: 0 } : { right: 0 }),
                ...(cut.top ? { top: 0 } : { bottom: 0 }),
                transform: [{ scaleX: cut.left ? 1 : -1 }, { scaleY: cut.top ? 1 : -1 }],
              }]} />
            ))}
          </>
        )}
      </View>
    );
  }

  function renderOutlineGrips() {
    const cuts = cornerCuts(outline);
    const grips = [
      ...walls.map(({ id, axis, side, label }) => {
        const vertical = axis === 'x';
        const { start, end } = wallSpan(cuts, axis, side, vertical ? boardHeight : boardWidth);
        const midpoint = (start + end) / 2;
        return {
          id, label: t(label), corner: false,
          x: vertical ? (side < 0 ? 0 : boardWidth) : midpoint,
          y: vertical ? midpoint : (side < 0 ? 0 : boardHeight),
          stepX: vertical ? 20 * side : 0, stepY: vertical ? 0 : 20 * side,
        };
      }),
      ...cuts.map((cut) => ({
        id: cut.id, label: t(cut.label), corner: true,
        x: cut.left ? cut.width : boardWidth - cut.width, y: cut.top ? cut.height : boardHeight - cut.height,
        stepX: cut.left ? 20 : -20, stepY: cut.top ? 20 : -20,
      })),
    ].map((grip) => ({ ...grip, x: gripGutter + grip.x * editorScale, y: gripGutter + grip.y * editorScale }));

    return grips.map(({ id, x, y, ...grip }) => {
      const spacing = Math.min(...grips.filter((other) => other.id !== id)
        .map((other) => Math.max(Math.abs(other.x - x), Math.abs(other.y - y))));
      const hitSize = fitSize(spacing, gripKnobSize, gripTouchSize);
      return <OutlineGrip key={id} part={id} x={x} y={y} hitSize={hitSize} {...grip}
        active={selection?.part === id} scale={editorScale} saving={saving}
        onAdjust={adjustOutline} onStart={startOutlineDrag} onMove={changeOutline}
        onDrop={finishOutlineDrag} onCancel={cancelOutlineDrag} />;
    });
  }

  function adjustOutline(part: OutlinePart, dx: number, dy: number) {
    if (outlineDrag.current) return;
    setSelection({ part });
    changeOutline(part, dx, dy);
  }

  return (
    <>
      <View style={preview.shared && styles.sharedPreviewFrame}>
        <View testID="layout-preview-frame" onLayout={({ nativeEvent: { layout } }) => { if (layout.width > 0) setWidth(layout.width); }}
          style={{ height: preview.height }}>
          {!draft && (previewZoomFactor > 1 ? (
            <ScrollView testID="layout-preview-horizontal-scroll" horizontal nestedScrollEnabled
              scrollEnabled={previewContentWidth > viewportWidth}
              contentOffset={{ x: (previewContentWidth - viewportWidth) / 2, y: 0 }}>
              <ScrollView testID="layout-preview-vertical-scroll" nestedScrollEnabled
                scrollEnabled={previewContentHeight > preview.height}
                contentOffset={{ x: 0, y: (previewContentHeight - preview.height) / 2 }}
                style={{ width: previewContentWidth, height: preview.height }}>
                <View style={{ width: previewContentWidth, height: previewContentHeight }}>
                  {renderBoard(false)}
                </View>
              </ScrollView>
            </ScrollView>
          ) : renderBoard(false))}
        </View>
        {preview.shared && (
          <View style={styles.previewZoomBar}>
            {!draft && (
              <>
                <ZoomButton increase={false} disabled={previewZoomFactor === 1}
                  onPress={() => setPreviewZoom(Math.max(1, previewZoomFactor - 0.5))} />
                <Text style={styles.previewZoomValue}>{Math.round(previewZoomFactor * 100)}%</Text>
                <ZoomButton increase disabled={previewZoomFactor >= maxPreviewZoom}
                  onPress={() => setPreviewZoom(Math.min(maxPreviewZoom, previewZoomFactor + 0.5))} />
              </>
            )}
          </View>
        )}
      </View>
      {draft && (
        <Modal animationType="fade" presentationStyle="fullScreen" onRequestClose={confirmFloorDelete ? () => setConfirmFloorDelete(false) : cancel}>
          <SafeAreaView style={styles.editor} accessibilityViewIsModal>
            <View style={styles.editorContent} accessibilityElementsHidden={confirmFloorDelete}
              importantForAccessibility={confirmFloorDelete ? 'no-hide-descendants' : 'auto'}>
              <Text accessibilityRole="header" style={[screenStyles.sectionHeading, styles.editorTitle]}>{t("edit_layout")}</Text>
              <View style={styles.workspace}>
                <ZoomSlider zoom={zoom} disabled={saving || draggingOutline} onChange={setZoom} />
                <View style={styles.editorMap}>
                  <LayoutFloorPicker floors={floorNumbers} selected={floorNumber} displayedNumbers={displayedNumbers} disabled={saving || draggingOutline}
                    onSelect={selectFloor} onAdd={addFloor} />
                  <View style={styles.editorPlan}>
                    <View style={styles.editorCanvas} onLayout={({ nativeEvent: { layout } }) => {
                      setEditorSize((current) => current?.width === layout.width && current.height === layout.height ? current : layout);
                    }}>
                      <View key={floorNumber} testID="layout-edit-touch-frame" collapsable={false}
                        style={{ width: boardWidth * editorScale + gripGutter * 2, height: boardHeight * editorScale + gripGutter * 2 }}>
                        {renderBoard(true)}
                        {renderOutlineGrips()}
                      </View>
                      {blocked && <Text accessibilityRole="alert" style={styles.wallHint}>{t("drag_any_spaces_that_overlap_a_wall")}</Text>}
                    </View>
                    {floorNumbers.length > 1 && (
                      <View style={styles.movePanel}>
                        <Text numberOfLines={1} style={styles.moveName}>{selectedFolder ? t("move_to_another_floor", selectedFolder.name) : t("select_a_space_to_move")}</Text>
                        {selectedFolder && (
                          <ScrollView horizontal keyboardShouldPersistTaps="handled" contentContainerStyle={styles.moveOptions}>
                            {floorNumbers.filter((number) => number !== floorNumber).map((number) => {
                              const displayed = displayedNumbers?.get(number) ?? number;
                              return (
                                <Pressable key={number} accessibilityRole="button" accessibilityLabel={t("move_to_floor", displayed)}
                                  disabled={saving || draggingOutline} onPress={() => moveToFloor(number)} style={styles.edit}>
                                  <Text style={styles.label}>{t("floor_2", displayed)}</Text>
                                </Pressable>
                              );
                            })}
                          </ScrollView>
                        )}
                        {selectedFolder && moveError && <Text accessibilityRole="alert" style={screenStyles.body}>{t("theres_no_room_on_that_floor")}</Text>}
                      </View>
                    )}
                  </View>
                </View>
              </View>
              {error && <Text accessibilityRole="alert" style={screenStyles.body}>{t("couldnt_save_the_layout_try_again")}</Text>}
              <View style={styles.editorFooter}>
                {floorNumber > 1 && (
                  <Pressable accessibilityRole="button" disabled={saving || draggingOutline} onPress={deleteFloor}
                    style={[styles.edit, styles.deleteFloorButton]}>
                    <Text style={[styles.label, styles.deleteFloorLabel]}>{t("delete_floor", displayedFloor)}</Text>
                  </Pressable>
                )}
                <Pressable accessibilityRole="button" disabled={saving || draggingOutline} onPress={finish} style={[styles.edit, styles.done]}>
                  <Text style={styles.label}>{saving ? t("saving") : t("done")}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" disabled={saving} onPress={cancel} style={styles.edit}>
                  <Text style={styles.label}>{t("cancel")}</Text>
                </Pressable>
              </View>
            </View>
            <DeleteConfirmation presentation="overlay" visible={confirmFloorDelete} busy={saving || draggingOutline}
              title={folders.length ? t("delete_floor_and_all_its_spaces", displayedFloor) : t("delete_floor_2", displayedFloor)}
              message={folders.length ? t("tap_done_to_delete_all_spaces_on", folders.length)
                : t("this_floor_will_be_deleted_when_you")}
              confirmLabel={t("delete_2")}
              onCancel={() => setConfirmFloorDelete(false)} onConfirm={deleteFloor} />
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}

function OutlineGuide({ ref, scale }: { ref: Ref<OutlineGuideHandle>; scale: number }) {
  const [preview, setPreview] = useState<{ part: OutlinePart; update: OutlineUpdate }>();
  useImperativeHandle(ref, () => ({
    show: (part, update) => setPreview({ part, update }),
    clear: () => setPreview(undefined),
  }), []);
  if (!preview) return null;

  const { part, update: { outline, shiftX, shiftY } } = preview;
  const cuts = cornerCuts(outline);
  const thickness = 2 / Math.max(scale, 0.2);
  const wall = walls.find(({ id }) => id === part);
  const corner = cuts.find(({ id }) => id === part);
  const lines: { left: number; top: number; width: number; height: number }[] = [];
  if (wall) {
    const vertical = wall.axis === 'x';
    const { start, end } = wallSpan(cuts, wall.axis, wall.side, vertical ? outline.height : outline.width);
    const length = Math.max(0, end - start);
    const distance = wall.side < 0 ? 0 : vertical ? outline.width : outline.height;
    lines.push(vertical
      ? { left: distance - thickness / 2, top: start, width: thickness, height: length }
      : { left: start, top: distance - thickness / 2, width: length, height: thickness });
  } else if (corner) {
    const hasCut = corner.width > 0 && corner.height > 0;
    const width = hasCut ? corner.width : 20;
    const height = hasCut ? corner.height : 20;
    const x = corner.left ? (hasCut ? width : 0) : outline.width - (hasCut ? width : 0);
    const y = corner.top ? (hasCut ? height : 0) : outline.height - (hasCut ? height : 0);
    lines.push(
      { left: corner.left === hasCut ? x - width : x, top: y - thickness / 2, width, height: thickness },
      { left: x - thickness / 2, top: corner.top === hasCut ? y - height : y, width: thickness, height },
    );
  }
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.outlineGuide]}>
      {lines.map((line, index) => (
        <View key={index} testID="layout-outline-guide-line" style={[styles.guideLine, {
          ...line, left: line.left + shiftX, top: line.top + shiftY,
        }]} />
      ))}
    </View>
  );
}

function ZoomSlider({ zoom, disabled, onChange }: { zoom: number; disabled: boolean; onChange: (value: number) => void }) {
  const { t } = useAppLanguage();
  const trackInset = 12;
  const [width, setWidth] = useState(0);
  const origin = useRef<number | undefined>(undefined);
  const percent = Math.round(zoom * 100);
  const progress = `${(zoom - minZoom) / (1 - minZoom) * 100}%` as const;

  function update(location: number) {
    if (disabled || width <= trackInset * 2 || !Number.isFinite(location)) return;
    const fraction = clamp((location - trackInset) / (width - trackInset * 2), 1);
    onChange(minZoom + fraction * (1 - minZoom));
  }

  return (
    <View style={styles.zoomRow}>
      <ZoomButton increase={false} disabled={disabled || zoom <= minZoom} onPress={() => onChange(fitSize(zoom - 0.1, minZoom, 1))} />
      <View accessible accessibilityRole="adjustable" accessibilityLabel={t("layout_zoom")}
        accessibilityState={{ disabled }} accessibilityValue={{ min: 45, max: 100, now: percent }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => {
          if (disabled) return;
          const delta = nativeEvent.actionName === 'increment' ? 0.05 : -0.05;
          onChange(fitSize(zoom + delta, minZoom, 1));
        }}
        style={styles.zoomSlider} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        onStartShouldSetResponder={() => !disabled}
        onResponderGrant={({ nativeEvent }) => {
          origin.current = nativeEvent.pageX - nativeEvent.locationX;
          update(nativeEvent.locationX);
        }}
        onResponderMove={({ nativeEvent }) => {
          if (origin.current !== undefined) update(nativeEvent.pageX - origin.current);
        }}
        onResponderRelease={({ nativeEvent }) => {
          if (origin.current !== undefined) update(nativeEvent.pageX - origin.current);
          origin.current = undefined;
        }}
        onResponderTerminate={() => { origin.current = undefined; }}>
        <View pointerEvents="none" style={[styles.zoomTrack, { left: trackInset, right: trackInset }]}>
          <View style={[styles.zoomFill, { width: progress }]} />
          <View style={[styles.zoomThumb, { left: progress }]} />
        </View>
      </View>
      <ZoomButton increase disabled={disabled || zoom >= 1} onPress={() => onChange(fitSize(zoom + 0.1, minZoom, 1))} />
      <Text style={styles.zoomValue} importantForAccessibility="no" accessibilityElementsHidden>{percent}%</Text>
    </View>
  );
}

function ZoomButton({ increase, disabled, onPress }: { increase: boolean; disabled: boolean; onPress: () => void }) {
  const { t } = useAppLanguage();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={increase ? t("zoom_in") : t("zoom_out")}
      disabled={disabled} onPress={onPress} style={[styles.zoomButton, disabled && styles.zoomButtonDisabled]}>
      <View pointerEvents="none" style={styles.zoomIcon}>
        <View style={styles.zoomLens}>
          <View style={styles.zoomMinus} />
          {increase && <View style={styles.zoomPlus} />}
        </View>
        <View style={styles.zoomHandle} />
      </View>
    </Pressable>
  );
}

const LayoutGrid = memo(function LayoutGrid({ columns, rows }: { columns: number; rows: number }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: columns }, (_, index) =>
        <View key={index} style={[styles.verticalLine, { left: index * 20 }]} />)}
      {Array.from({ length: rows }, (_, index) =>
        <View key={index} style={[styles.horizontalLine, { top: index * 20 }]} />)}
    </View>
  );
});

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

function OutlineGrip({ part, label, corner, x, y, hitSize, stepX, stepY, scale, saving, active, onAdjust, onStart, onMove, onDrop, onCancel }: {
  part: OutlinePart; x: number; y: number; hitSize: number; scale: number; saving: boolean; active: boolean;
  label: string; corner: boolean; stepX: number; stepY: number;
  onAdjust: (part: OutlinePart, dx: number, dy: number) => void;
  onStart: (part: OutlinePart) => void;
  onMove: (part: OutlinePart, dx: number, dy: number) => void;
  onDrop: (part: OutlinePart, dx: number, dy: number) => void;
  onCancel: (part: OutlinePart) => void;
}) {
  const { t } = useAppLanguage();
  const drag = useRef<{ x: number; y: number; scale: number; dx: number; dy: number; frame?: number } | undefined>(undefined);
  const move = useRef(onMove);
  move.current = onMove;
  useEffect(() => () => {
    if (drag.current?.frame !== undefined) cancelAnimationFrame(drag.current.frame);
  }, []);

  function updateDrag(event: GestureResponderEvent, release = false) {
    const gesture = drag.current;
    if (!gesture) return;
    const { pageX, pageY } = event.nativeEvent;
    if (Number.isFinite(pageX) && Number.isFinite(pageY)) {
      gesture.dx = (pageX - gesture.x) / gesture.scale;
      gesture.dy = (pageY - gesture.y) / gesture.scale;
    }
    if (release) {
      if (gesture.frame !== undefined) cancelAnimationFrame(gesture.frame);
      drag.current = undefined;
      onDrop(part, gesture.dx, gesture.dy);
    } else if (gesture.frame === undefined) {
      gesture.frame = requestAnimationFrame(() => {
        if (drag.current !== gesture) return;
        gesture.frame = undefined;
        move.current(part, gesture.dx, gesture.dy);
      });
    }
  }
  return (
    <View accessible accessibilityLabel={label} accessibilityState={{ selected: active }}
      onStartShouldSetResponder={() => !saving}
      onResponderGrant={({ nativeEvent }) => {
        drag.current = { x: nativeEvent.pageX, y: nativeEvent.pageY, scale, dx: 0, dy: 0 };
        onStart(part);
      }}
      onResponderMove={(event) => updateDrag(event)}
      onResponderRelease={(event) => updateDrag(event, true)}
      onResponderTerminate={() => {
        if (drag.current?.frame !== undefined) cancelAnimationFrame(drag.current.frame);
        drag.current = undefined;
        onCancel(part);
      }}
      onResponderTerminationRequest={() => false}
      accessibilityActions={[{ name: 'increment', label: corner ? t("indent_corner") : t("extend_wall") },
        { name: 'decrement', label: corner ? t("restore_corner") : t("shorten_wall") }]}
      onAccessibilityAction={({ nativeEvent }) => {
        if (saving) return;
        const direction = nativeEvent.actionName === 'increment' ? 1 : -1;
        onAdjust(part, stepX * direction, stepY * direction);
      }}
      style={[styles.outlineGrip, {
        left: x - hitSize / 2, top: y - hitSize / 2, width: hitSize, height: hitSize,
      }]}>
      <View pointerEvents="none" style={[styles.outlineKnob, active && styles.activeOutlineKnob]} />
    </View>
  );
}

function SpaceTile({ folder, width, height, x, y, horizontalTravel, verticalTravel, editing, selected, saving, scale, onSelect, onMove, onResize }: {
  folder: Space; width: number; height: number; x: number; y: number; horizontalTravel: number; verticalTravel: number;
  editing: boolean; selected: boolean; saving: boolean; scale: number; onSelect: () => void; onMove: (dx: number, dy: number) => void;
  onResize: (dx: number, dy: number) => void;
}) {
  const { t } = useAppLanguage();
  const drag = useTileDrag(editing && !saving, scale, onSelect, onMove);
  const resize = useTileDrag(editing && !saving, scale, onSelect, onResize);
  const liveWidth = fitSize(width + (resize.offset?.x ?? 0), minTileWidth, width + horizontalTravel - x);
  const liveHeight = fitSize(height + (resize.offset?.y ?? 0), minTileHeight, height + verticalTravel - y);
  const face = (
    <>
      {editing ? (
        <View style={styles.smallThumbnail}>
          <View style={styles.scaledThumbnail}><LayoutThumbnail name={folder.name} coverPath={folder.coverPath} /></View>
        </View>
      ) : <LayoutThumbnail name={folder.name} coverPath={folder.coverPath} />}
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
    }, (selected || drag.offset || resize.offset) && styles.raisedTile]}>
      {editing ? (
        <>
        <View {...drag.handlers} accessible accessibilityLabel={folder.name}
          accessibilityState={{ selected }}
          accessibilityValue={{ text: t("width_height", Math.round(liveWidth), Math.round(liveHeight)) }}
          accessibilityActions={[{ name: 'activate', label: t("select_space") }, ...[...moveActions, ...resizeActions].map(({ name, label }) => ({ name, label: t(label) }))]}
          onAccessibilityAction={({ nativeEvent }) => {
            if (saving) return;
            const direction = moveActions.find(({ name }) => name === nativeEvent.actionName);
            const size = resizeActions.find(({ name }) => name === nativeEvent.actionName);
            if (nativeEvent.actionName === 'activate' || direction || size) onSelect();
            if (direction) onMove(direction.x, direction.y);
            if (size) onResize(size.x, size.y);
          }} style={[styles.tile, styles.editableTile, selected && styles.selectedTile]}>
          {face}
        </View>
        <View {...resize.handlers} style={styles.resizeTarget}>
          <View pointerEvents="none" style={[styles.resizeGrip, selected && styles.selectedResizeGrip]} />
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
  wallHint: { position: 'absolute', bottom: 0, color: colors.accent, backgroundColor: colors.surface, padding: 8, borderRadius: 8 },
  editor: { flex: 1, backgroundColor: colors.background },
  editorContent: { flex: 1, paddingHorizontal: 16, gap: 12 },
  editorTitle: { textAlign: 'center', paddingVertical: 12 },
  editorFooter: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, paddingBottom: 8 },
  deleteFloorButton: { marginRight: 'auto' },
  deleteFloorLabel: { color: colors.accent },
  movePanel: {
    alignSelf: 'flex-start', width: 208, maxWidth: '100%', minHeight: 74, paddingHorizontal: 8, paddingTop: 6,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.surface,
  },
  moveName: { color: colors.text, fontSize: 13, fontWeight: '700' },
  moveOptions: { flexDirection: 'row', gap: 6, paddingVertical: 4 },
  workspace: { flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surface },
  editorMap: { flex: 1, flexDirection: 'row', padding: 6, gap: 6, alignItems: 'flex-end', backgroundColor: colors.background },
  editorPlan: { flex: 1, minWidth: 0, alignSelf: 'stretch', gap: 6 },
  zoomRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  zoomButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  zoomButtonDisabled: { opacity: 0.45 },
  zoomIcon: { width: 22, height: 22 },
  zoomLens: { width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, borderColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  zoomMinus: { width: 7, height: 1.5, borderRadius: 1, backgroundColor: colors.text },
  zoomPlus: { position: 'absolute', width: 1.5, height: 7, borderRadius: 1, backgroundColor: colors.text },
  zoomHandle: { position: 'absolute', width: 8, height: 1.5, right: 0, bottom: 4, borderRadius: 1, backgroundColor: colors.text, transform: [{ rotate: '45deg' }] },
  zoomSlider: { flex: 1, height: 44, justifyContent: 'center' },
  zoomTrack: { position: 'absolute', height: 5, borderRadius: 3, backgroundColor: colors.border, justifyContent: 'center' },
  zoomFill: { height: 5, borderRadius: 3, backgroundColor: colors.accent },
  zoomThumb: { position: 'absolute', width: 20, height: 20, marginLeft: -10, borderRadius: 10, borderWidth: 2, borderColor: colors.accent, backgroundColor: colors.surface },
  zoomValue: { minWidth: 44, textAlign: 'right', color: colors.muted, fontVariant: ['tabular-nums'] },
  editorCanvas: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.background },
  sharedPreviewFrame: { borderRadius: 16, overflow: 'hidden', backgroundColor: colors.surface },
  previewZoomBar: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', paddingHorizontal: 4 },
  previewZoomValue: { minWidth: 42, textAlign: 'center', color: colors.muted, fontVariant: ['tabular-nums'] },
  edit: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 10 },
  done: { backgroundColor: colors.primary },
  label: { color: colors.text, fontWeight: '700', fontSize: 14 },
  board: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.border, borderRadius: 16, overflow: 'hidden' },
  outlineGrip: { position: 'absolute', zIndex: 2, alignItems: 'center', justifyContent: 'center' },
  outlineGuide: { zIndex: 1 },
  guideLine: { position: 'absolute', backgroundColor: colors.accent, opacity: 0.75 },
  outlineKnob: { width: gripKnobSize, height: gripKnobSize, borderRadius: gripKnobSize / 2, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.muted },
  activeOutlineKnob: { backgroundColor: colors.accent, borderColor: colors.accent },
  cornerHighlight: { position: 'absolute', width: 26, height: 26, borderTopLeftRadius: 16, borderTopWidth: 2, borderLeftWidth: 2, borderColor: colors.accent },
  cut: { position: 'absolute', backgroundColor: colors.background, borderColor: colors.border, zIndex: 2 },
  verticalLine: { position: 'absolute', width: StyleSheet.hairlineWidth, top: 0, bottom: 0, backgroundColor: colors.border },
  horizontalLine: { position: 'absolute', height: StyleSheet.hairlineWidth, left: 0, right: 0, backgroundColor: colors.border },
  tilePosition: { position: 'absolute' },
  raisedTile: { zIndex: 1 },
  tile: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 5, gap: 2, borderRadius: 11, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.primarySoft },
  resizeTarget: { position: 'absolute', right: 0, bottom: 0, width: 28, height: 28, alignItems: 'flex-end', justifyContent: 'flex-end', padding: 4 },
  resizeGrip: { width: 13, height: 13, borderBottomWidth: 2, borderRightWidth: 2, borderColor: colors.muted, borderBottomRightRadius: 3 },
  selectedResizeGrip: { borderColor: colors.accent },
  editableTile: { borderStyle: 'dashed', borderColor: colors.muted },
  selectedTile: { backgroundColor: colors.primary, borderColor: colors.accent, borderStyle: 'solid', borderWidth: 2 },
  name: { color: colors.text, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  smallThumbnail: { height: 32, justifyContent: 'center' },
  scaledThumbnail: { transform: [{ scale: 0.67 }] },
  dimensions: { color: colors.muted, fontSize: 11, fontVariant: ['tabular-nums'] },
});
