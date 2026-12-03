import { randomUUID } from 'expo-crypto';
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import { copyItemPhoto, discardItemPhoto, discardStoredItemPhoto } from '../itemPhotoFiles';
import type { FolderCover, PlaceCover } from '../placeCovers';
import { migrateDatabase } from './migrate';

let database: Promise<SQLiteDatabase> | undefined;

async function openStorage() {
  const db = await openDatabaseAsync('where-did-i-put-it.db');
  try {
    await migrateDatabase(db);
    return db;
  } catch (error) {
    await db.closeAsync();
    throw error;
  }
}

export function getStorage() {
  database ??= openStorage().catch((error: unknown) => {
    database = undefined;
    throw error;
  });
  return database;
}

export async function listRootFolders() {
  const db = await getStorage();
  return db.getAllAsync<{ id: string; name: string; coverPath?: string | null }>(
    'SELECT id, name, cover_path AS coverPath FROM folders WHERE parent_id IS NULL ORDER BY created_at, id',
  );
}

export async function getFolderPath(id: string) {
  const db = await getStorage();
  const ancestors = await db.getAllAsync<{ id: string; name: string; parent_id: string | null; cover_path: string | null }>(
    `WITH RECURSIVE ancestors AS (
       SELECT id, name, parent_id, cover_path FROM folders WHERE id = ?
       UNION
       SELECT folders.id, folders.name, folders.parent_id, folders.cover_path
       FROM folders JOIN ancestors ON folders.id = ancestors.parent_id
     )
     SELECT id, name, parent_id, cover_path FROM ancestors`,
    id,
  );
  const byId = new Map(ancestors.map((folder) => [folder.id, folder]));
  const path: { id: string; name: string; coverPath?: string | null }[] = [];
  let nextId: string | null = id;
  while (nextId !== null) {
    const folder = byId.get(nextId);
    if (!folder) return [];
    path.push({ id: folder.id, name: folder.name, coverPath: folder.cover_path });
    byId.delete(nextId);
    nextId = folder.parent_id;
  }
  return path.reverse();
}

export async function listChildFolders(parentId: string) {
  const db = await getStorage();
  return db.getAllAsync<{
    id: string; name: string; coverPath?: string | null;
    layoutX?: number | null; layoutY?: number | null;
    layoutWidth?: number | null; layoutHeight?: number | null;
    parentOutline?: string | null;
    firstChildName?: string | null; secondChildName?: string | null; childCount?: number;
    firstItemName?: string | null; secondItemName?: string | null; itemCount?: number;
  }>(
    `WITH locations AS (
       SELECT id, parent_id, name, cover_path, created_at, layout_x, layout_y, layout_width, layout_height FROM folders WHERE parent_id = ?
     ), ranked_children AS (
       SELECT child.parent_id, child.name,
              ROW_NUMBER() OVER (PARTITION BY child.parent_id ORDER BY child.created_at, child.id) AS position
       FROM folders AS child JOIN locations ON locations.id = child.parent_id
     ), child_summaries AS (
       SELECT parent_id, COUNT(*) AS childCount,
              MAX(CASE WHEN position = 1 THEN name END) AS firstChildName,
              MAX(CASE WHEN position = 2 THEN name END) AS secondChildName
       FROM ranked_children GROUP BY parent_id
     ), ranked_items AS (
       SELECT item.folder_id, item.name,
              ROW_NUMBER() OVER (PARTITION BY item.folder_id ORDER BY item.created_at DESC, item.id) AS position
       FROM items AS item JOIN locations ON locations.id = item.folder_id
     ), item_summaries AS (
       SELECT folder_id, COUNT(*) AS itemCount,
              MAX(CASE WHEN position = 1 THEN name END) AS firstItemName,
              MAX(CASE WHEN position = 2 THEN name END) AS secondItemName
       FROM ranked_items GROUP BY folder_id
     )
     SELECT locations.id, locations.name, locations.cover_path AS coverPath,
            locations.layout_x AS layoutX, locations.layout_y AS layoutY,
            locations.layout_width AS layoutWidth, locations.layout_height AS layoutHeight,
            (SELECT layout_outline FROM folders WHERE folders.id = locations.parent_id) AS parentOutline,
            child_summaries.firstChildName, child_summaries.secondChildName,
            COALESCE(child_summaries.childCount, 0) AS childCount,
            item_summaries.firstItemName, item_summaries.secondItemName,
            COALESCE(item_summaries.itemCount, 0) AS itemCount
     FROM locations
     LEFT JOIN child_summaries ON child_summaries.parent_id = locations.id
     LEFT JOIN item_summaries ON item_summaries.folder_id = locations.id
     ORDER BY locations.created_at, locations.id`,
    parentId,
  );
}

export type FolderLayoutPosition = { id: string; x: number; y: number; width?: number; height?: number };
export type OutlineCorner = 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight';
export type FolderOutline = {
  width: number; height: number; cutWidth: number; cutHeight: number;
  cuts?: Partial<Record<OutlineCorner, { width: number; height: number }>>;
};

export async function saveFolderLayout(parentId: string, positions: FolderLayoutPosition[], outline?: FolderOutline) {
  if (positions.some(({ x, y, width, height }) => !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0
    || [width, height].some((size) => size !== undefined && (!Number.isFinite(size) || size <= 0)))) {
    throw new Error('보관 공간의 위치가 올바르지 않아요.');
  }
  const db = await getStorage();
  await db.withExclusiveTransactionAsync(async (transaction) => {
    if (outline) {
      const result = await transaction.runAsync('UPDATE folders SET layout_outline = ? WHERE id = ?', JSON.stringify(outline), parentId);
      if (!result.changes) throw new Error('보관 공간을 찾을 수 없어요.');
    }
    for (const { id, x, y, width, height } of positions) {
      const result = await transaction.runAsync(
        'UPDATE folders SET layout_x = ?, layout_y = ?, layout_width = ?, layout_height = ? WHERE id = ? AND parent_id = ?',
        x, y, width ?? null, height ?? null, id, parentId,
      );
      if (!result.changes) throw new Error('보관 공간을 찾을 수 없어요.');
    }
  });
}

export async function listFolderTree() {
  const db = await getStorage();
  return db.getAllAsync<{ id: string; name: string; parentId: string | null }>(
    'SELECT id, name, parent_id AS parentId FROM folders ORDER BY created_at, id',
  );
}

export async function listRootChildFolders() {
  const db = await getStorage();
  return db.getAllAsync<{ id: string; name: string; locationId: string }>(
    `SELECT child.id, child.name, parent.id AS locationId
     FROM folders AS child JOIN folders AS parent ON child.parent_id = parent.id
     WHERE parent.parent_id IS NULL
     ORDER BY child.created_at, child.id`,
  );
}

export function createChildFolder(parentId: string, name: string, cover: FolderCover) {
  return createFolder(parentId, name, cover);
}

export function createRootFolder(name: string, cover: PlaceCover) {
  return createFolder(null, name, cover);
}

async function createFolder(parentId: string | null, name: string, cover: PlaceCover | FolderCover) {
  const folder = { id: randomUUID(), name: name.trim() };
  if (!folder.name) throw new Error('폴더 이름을 입력해 주세요.');

  const db = await getStorage();
  const now = new Date().toISOString();
  const saved = 'photo' in cover ? await copyItemPhoto(cover.photo, folder.id, 'place-covers') : undefined;
  const coverPath = 'icon' in cover ? `icon:${cover.icon}` : saved?.relativePath ?? null;
  try {
    await db.runAsync(
      'INSERT INTO folders (id, parent_id, name, created_at, updated_at, cover_path) VALUES (?, ?, ?, ?, ?, ?)',
      folder.id, parentId, folder.name, now, now, coverPath,
    );
    return { ...folder, coverPath };
  } catch (error) {
    if (saved) discardItemPhoto(saved.file);
    throw error;
  }
}

export async function renameFolder(id: string, name: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('폴더 이름을 입력해 주세요.');

  const db = await getStorage();
  const result = await db.runAsync(
    'UPDATE folders SET name = ?, updated_at = ? WHERE id = ?',
    trimmed,
    new Date().toISOString(),
    id,
  );
  if (result.changes === 0) throw new Error('보관 장소를 찾을 수 없어요.');
}

export async function updateFolderCover(id: string, cover: FolderCover | PlaceCover, scope: 'root' | 'child') {
  const db = await getStorage();
  const stored = 'photo' in cover
    ? await copyItemPhoto(cover.photo, randomUUID(), 'place-covers')
    : { relativePath: `icon:${cover.icon}` };
  const nextPath = stored.relativePath;
  let previousPath: string | null = null;
  try {
    await db.withExclusiveTransactionAsync(async (transaction) => {
      const previous = await transaction.getFirstAsync<{ coverPath: string | null }>(
        `SELECT cover_path AS coverPath FROM folders WHERE id = ? AND parent_id ${scope === 'root' ? 'IS NULL' : 'IS NOT NULL'}`, id,
      );
      if (!previous) throw new Error('보관 위치를 찾을 수 없어요.');
      previousPath = previous.coverPath;
      await transaction.runAsync(
        'UPDATE folders SET cover_path = ?, updated_at = ? WHERE id = ?',
        nextPath, new Date().toISOString(), id,
      );
    });
  } catch (error) {
    if ('file' in stored) discardItemPhoto(stored.file);
    throw error;
  }
  if (previousPath !== nextPath) discardFolderCover(previousPath);
  return nextPath;
}

function discardFolderCover(path: string | null) {
  if (path && /^place-covers\/[a-f0-9-]+(?:\.[a-z0-9]{1,8})?$/i.test(path)) discardItemPhoto(path);
}

export type FolderContents = { folderCount: number; itemCount: number };

const folderSubtreeFor = (scope: 'root' | 'child') => `WITH RECURSIVE subtree(id, depth) AS (
  SELECT id, 0 FROM folders WHERE id = ? AND parent_id ${scope === 'root' ? 'IS NULL' : 'IS NOT NULL'}
  UNION ALL
  SELECT child.id, subtree.depth + 1 FROM folders AS child JOIN subtree ON child.parent_id = subtree.id
)`;

type FolderDeletion =
  | { status: 'unavailable' }
  | { status: 'confirm'; contents: FolderContents }
  | { status: 'deleted'; covers: (string | null)[]; photos: (string | null)[] };

export function deleteChildFolder(id: string, confirmed?: FolderContents) {
  return deleteFolderSubtree(id, 'child', confirmed);
}

export function deleteRootFolder(id: string, confirmed?: FolderContents) {
  return deleteFolderSubtree(id, 'root', confirmed);
}

async function deleteFolderSubtree(id: string, scope: 'root' | 'child', confirmed?: FolderContents) {
  const db = await getStorage();
  const folderSubtree = folderSubtreeFor(scope);
  const deletion: { outcome: FolderDeletion } = { outcome: { status: 'unavailable' } };
  await db.withExclusiveTransactionAsync(async (transaction) => {
    const folders = await transaction.getAllAsync<{ id: string; coverPath: string | null }>(
      `${folderSubtree}
       SELECT folders.id, folders.cover_path AS coverPath
       FROM folders JOIN subtree ON folders.id = subtree.id ORDER BY subtree.depth DESC`,
      id,
    );
    if (folders.length === 0) return;

    const items = await transaction.getAllAsync<{ photoPath: string | null }>(
      `${folderSubtree}
       SELECT item_images.relative_path AS photoPath
       FROM items JOIN subtree ON items.folder_id = subtree.id
       LEFT JOIN item_images ON item_images.item_id = items.id`,
      id,
    );
    const contents = { folderCount: folders.length - 1, itemCount: items.length };
    if ((contents.folderCount || contents.itemCount)
      && (confirmed?.folderCount !== contents.folderCount || confirmed?.itemCount !== contents.itemCount)) {
      deletion.outcome = { status: 'confirm', contents };
      return;
    }

    const extraPhotos = items.length ? await transaction.getAllAsync<{ photoPath: string }>(
      `${folderSubtree}
       SELECT item_extra_images.relative_path AS photoPath FROM item_extra_images
       JOIN items ON items.id = item_extra_images.item_id JOIN subtree ON items.folder_id = subtree.id`,
      id,
    ) : [];
    if (items.length > 0) {
      await transaction.runAsync(
        `${folderSubtree}
         DELETE FROM item_extra_images WHERE item_id IN (SELECT id FROM items WHERE folder_id IN (SELECT id FROM subtree))`,
        id,
      );
      await transaction.runAsync(
        `${folderSubtree}
         DELETE FROM item_images WHERE item_id IN (SELECT id FROM items WHERE folder_id IN (SELECT id FROM subtree))`,
        id,
      );
      await transaction.runAsync(
        `${folderSubtree} DELETE FROM items WHERE folder_id IN (SELECT id FROM subtree)`, id,
      );
    }
    // Child rows must go first because the parent foreign key uses RESTRICT.
    for (const folder of folders) {
      await transaction.runAsync('DELETE FROM folders WHERE id = ?', folder.id);
    }
    deletion.outcome = {
      status: 'deleted',
      covers: folders.map((folder) => folder.coverPath),
      photos: [...items, ...extraPhotos].map(({ photoPath }) => photoPath),
    };
  });

  const { outcome } = deletion;
  if (outcome.status === 'deleted') {
    outcome.covers.forEach(discardFolderCover);
    outcome.photos.forEach((path) => { if (path) discardStoredItemPhoto(path); });
    return { status: 'deleted' } as const;
  }
  return outcome;
}
