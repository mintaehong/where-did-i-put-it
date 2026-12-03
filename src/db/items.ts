import { randomUUID } from 'expo-crypto';

import { copyItemPhoto, discardItemPhoto, discardStoredItemPhoto, type SelectedPhoto } from '../itemPhotoFiles';
import { findItemMentions } from '../itemMentions';
import { getFolderPath, getStorage } from './folders';

type Item = { id: string; name: string; photoPath: string | null };
type DatedItem = Item & { createdAt?: string; updatedAt?: string };

const itemColumns = 'items.id, items.name, item_images.relative_path AS photoPath';
const dateColumns = `items.created_at AS createdAt,
  MAX(items.updated_at, COALESCE(item_images.created_at, items.updated_at)) AS updatedAt`;
const itemTables = 'FROM items LEFT JOIN item_images ON item_images.item_id = items.id';
type PhotoSlot = 'main' | 'extra';
const imageTable = (slot: PhotoSlot) => slot === 'extra' ? 'item_extra_images' : 'item_images';
const insertPhoto = (slot: PhotoSlot) => `INSERT INTO ${imageTable(slot)} (id, item_id, relative_path, mime_type, byte_size, created_at) VALUES (?, ?, ?, ?, ?, ?)`;
const insertImage = insertPhoto('main');
const insertItem = `INSERT INTO items (id, folder_id, name, note, created_at, updated_at)
  SELECT ?, id, ?, ?, ?, ? FROM folders WHERE id = ?`;

export type ItemDraft = { name: string; photo?: SelectedPhoto; extraPhotos?: SelectedPhoto[]; note?: string };

const recentItemsByLocationCte = `WITH RECURSIVE location_folders(folder_id, location_id) AS (
       SELECT id, id FROM folders WHERE parent_id IS NULL
       UNION
       SELECT folders.id, location_folders.location_id
       FROM folders JOIN location_folders ON folders.parent_id = location_folders.folder_id
     ),
     ranked_items AS (
       SELECT items.id, items.name, location_folders.location_id,
         COUNT(*) OVER (PARTITION BY location_folders.location_id) AS item_count,
         ROW_NUMBER() OVER (
           PARTITION BY location_folders.location_id ORDER BY items.created_at DESC, items.id DESC
         ) AS position
       FROM items JOIN location_folders ON items.folder_id = location_folders.folder_id
     )`;

export async function listItems(folderId: string) {
  const db = await getStorage();
  return db.getAllAsync<Item>(
    `SELECT ${itemColumns} ${itemTables} WHERE items.folder_id = ? ORDER BY items.created_at, items.id`,
    folderId,
  );
}

export async function listRecentItemsByLocation() {
  const db = await getStorage();
  return db.getAllAsync<Item & { locationId: string; itemCount: number }>(
    `${recentItemsByLocationCte}
     SELECT ranked_items.id, ranked_items.name, ranked_items.location_id AS locationId,
            ranked_items.item_count AS itemCount,
            item_images.relative_path AS photoPath
     FROM ranked_items LEFT JOIN item_images ON item_images.item_id = ranked_items.id
     WHERE ranked_items.position <= 3
     ORDER BY ranked_items.location_id, ranked_items.position`,
  );
}

export async function getItemDetails(id: string) {
  const db = await getStorage();
  const item = await db.getFirstAsync<DatedItem & { folderId: string; note: string | null; isFavorite?: 0 | 1 }>(
    `SELECT ${itemColumns}, ${dateColumns}, items.folder_id AS folderId, items.note, items.is_favorite AS isFavorite
     ${itemTables} WHERE items.id = ?`,
    id,
  );
  if (!item) return null;

  const [path, photos] = await Promise.all([
    getFolderPath(item.folderId),
    db.getAllAsync<{ path: string }>(
      'SELECT relative_path AS path FROM item_extra_images WHERE item_id = ? ORDER BY rowid', id,
    ),
  ]);
  return { ...item, path, ...(photos.length ? { extraPhotoPaths: photos.map((photo) => photo.path) } : {}) };
}

export async function setItemFavorite(id: string, favorite: boolean) {
  const db = await getStorage();
  const result = await db.runAsync('UPDATE items SET is_favorite = ? WHERE id = ?', favorite ? 1 : 0, id);
  if (!result.changes) throw new Error('물건을 찾을 수 없어요.');
}
export async function saveItemNote(id: string, note: string) {
  const value = note.trim() || null;
  const db = await getStorage();
  const result = await db.runAsync(
    'UPDATE items SET note = ?, updated_at = ? WHERE id = ?',
    value,
    new Date().toISOString(),
    id,
  );
  if (!result.changes) throw new Error('물건을 찾을 수 없어요.');
  return value;
}

export async function searchItems(name: string, locationId: string) {
  const query = name.trim();
  if (!query) return [];

  const db = await getStorage();
  const items = await db.getAllAsync<DatedItem & { folderId: string }>(
    `WITH RECURSIVE location_folders(id) AS (
       SELECT id FROM folders WHERE id = ?
       UNION
       SELECT folders.id FROM folders JOIN location_folders ON folders.parent_id = location_folders.id
     )
     SELECT ${itemColumns}, ${dateColumns}, items.folder_id AS folderId ${itemTables}
     WHERE items.folder_id IN (SELECT id FROM location_folders)
       AND instr(lower(items.name), lower(?)) > 0
     ORDER BY items.name, items.id`,
    locationId,
    query,
  );
  return withItemPaths(items);
}

export async function askForItems(question: string) {
  if (!question.trim()) return [];
  const db = await getStorage();
  const items = await db.getAllAsync<DatedItem & { folderId: string }>(
    `SELECT ${itemColumns}, ${dateColumns}, items.folder_id AS folderId ${itemTables} ORDER BY items.name, items.id`,
  );
  return withItemPaths(findItemMentions(question, items));
}

export async function listFavoriteItems() {
  const db = await getStorage();
  const items = await db.getAllAsync<DatedItem & { folderId: string }>(
    `SELECT ${itemColumns}, ${dateColumns}, items.folder_id AS folderId ${itemTables}
     WHERE items.is_favorite = 1 ORDER BY items.created_at DESC, items.id DESC`,
  );
  return withItemPaths(items);
}

export async function listRecentItems() {
  const db = await getStorage();
  const items = await db.getAllAsync<DatedItem & { folderId: string }>(
    `${recentItemsByLocationCte}
     SELECT ${itemColumns}, ${dateColumns}, items.folder_id AS folderId ${itemTables}
     JOIN ranked_items ON ranked_items.id = items.id
     WHERE ranked_items.position <= 3
     ORDER BY items.created_at DESC, items.id DESC`,
  );
  return withItemPaths(items);
}

async function withItemPaths(items: (DatedItem & { folderId: string })[]) {
  const paths = new Map<string, ReturnType<typeof getFolderPath>>();
  return Promise.all(items.map(async (item) => {
    const path = paths.get(item.folderId) ?? getFolderPath(item.folderId);
    paths.set(item.folderId, path);
    return { ...item, path: await path };
  }));
}

export async function renameItem(id: string, name: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('물건 이름을 입력해 주세요.');

  const db = await getStorage();
  const result = await db.runAsync(
    'UPDATE items SET name = ?, updated_at = ? WHERE id = ?',
    trimmed,
    new Date().toISOString(),
    id,
  );
  if (!result.changes) throw new Error('물건을 찾을 수 없어요.');
}

export async function moveItem(itemId: string, folderId: string) {
  const db = await getStorage();
  const result = await db.runAsync(
    `UPDATE items SET folder_id = ?, updated_at = ?
     WHERE id = ? AND EXISTS (SELECT 1 FROM folders WHERE id = ?)`,
    folderId, new Date().toISOString(), itemId, folderId,
  );
  if (!result.changes) throw new Error('물건이나 보관 위치를 찾을 수 없어요.');
}

export async function attachItemPhoto(itemId: string, photo: SelectedPhoto, slot: PhotoSlot = 'main') {
  const db = await getStorage();
  const imageId = randomUUID();
  const saved = await copyItemPhoto(photo, imageId);
  try {
    await db.withExclusiveTransactionAsync(async (transaction) => {
      const now = new Date().toISOString();
      if (slot === 'extra' && !await transaction.getFirstAsync('SELECT id FROM item_images WHERE item_id = ?', itemId)) {
        throw new Error('대표 사진을 먼저 추가해 주세요.');
      }
      await transaction.runAsync(insertPhoto(slot), imageId, itemId, saved.relativePath, photo.mimeType ?? null, saved.size, now);
      await touchItem(transaction, itemId, now);
    });
    return saved.relativePath;
  } catch (error) {
    discardItemPhoto(saved.file);
    throw error;
  }
}

export async function replaceItemPhoto(itemId: string, previousPath: string, photo: SelectedPhoto, slot: PhotoSlot = 'main') {
  const db = await getStorage();
  const saved = await copyItemPhoto(photo, randomUUID());
  try {
    await db.withExclusiveTransactionAsync(async (transaction) => {
      const now = new Date().toISOString();
      const result = await transaction.runAsync(
        `UPDATE ${imageTable(slot)} SET relative_path = ?, mime_type = ?, byte_size = ?, created_at = ?
         WHERE item_id = ? AND relative_path = ?`,
        saved.relativePath, photo.mimeType ?? null, saved.size, now, itemId, previousPath,
      );
      if (!result.changes) throw new Error('교체할 사진을 찾을 수 없어요.');
      await touchItem(transaction, itemId, now);
    });
  } catch (error) {
    discardItemPhoto(saved.file);
    throw error;
  }

  discardStoredItemPhoto(previousPath);
  return saved.relativePath;
}

export async function removeItemPhoto(itemId: string, photoPath: string, slot: PhotoSlot = 'main') {
  const db = await getStorage();
  let promoted: string | undefined;
  await db.withExclusiveTransactionAsync(async (transaction) => {
    const result = await transaction.runAsync(
      `DELETE FROM ${imageTable(slot)} WHERE item_id = ? AND relative_path = ?`, itemId, photoPath,
    );
    if (!result.changes) throw new Error('삭제할 사진을 찾을 수 없어요.');
    if (slot === 'main') {
      const next = await transaction.getFirstAsync<{ id: string; relative_path: string }>(
        'SELECT id, relative_path FROM item_extra_images WHERE item_id = ? ORDER BY rowid LIMIT 1', itemId,
      );
      if (next) {
        await transaction.runAsync(`INSERT INTO item_images (id, item_id, relative_path, mime_type, byte_size, created_at)
          SELECT id, item_id, relative_path, mime_type, byte_size, created_at FROM item_extra_images WHERE id = ?`, next.id);
        await transaction.runAsync('DELETE FROM item_extra_images WHERE id = ?', next.id);
        promoted = next.relative_path;
      }
    }
    await touchItem(transaction, itemId, new Date().toISOString());
  });
  discardStoredItemPhoto(photoPath);
  return promoted;
}

async function touchItem(db: Awaited<ReturnType<typeof getStorage>>, id: string, timestamp: string) {
  const result = await db.runAsync('UPDATE items SET updated_at = ? WHERE id = ?', timestamp, id);
  if (!result.changes) throw new Error('물건을 찾을 수 없어요.');
}

export async function deleteItem(itemId: string) {
  const db = await getStorage();
  let photoPaths: string[] = [];
  await db.withExclusiveTransactionAsync(async (transaction) => {
    const images = await transaction.getAllAsync<{ relative_path: string }>(
      'SELECT relative_path FROM item_images WHERE item_id = ? UNION ALL SELECT relative_path FROM item_extra_images WHERE item_id = ?',
      itemId, itemId,
    );
    await transaction.runAsync('DELETE FROM item_extra_images WHERE item_id = ?', itemId);
    await transaction.runAsync('DELETE FROM item_images WHERE item_id = ?', itemId);
    const result = await transaction.runAsync('DELETE FROM items WHERE id = ?', itemId);
    if (!result.changes) throw new Error('삭제할 물건을 찾을 수 없어요.');
    photoPaths = images.map(({ relative_path }) => relative_path);
  });

  photoPaths.forEach(discardStoredItemPhoto);
}

export async function createItem(folderId: string, name: string, { photo, note }: {
  photo?: SelectedPhoto;
  note?: string;
} = {}): Promise<Item> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('물건 이름을 입력해 주세요.');

  const item = { id: randomUUID(), name: trimmed, photoPath: null };
  const now = new Date().toISOString();
  const db = await getStorage();
  const params = [item.id, item.name, note?.trim() || null, now, now, folderId];
  if (!photo) {
    const result = await db.runAsync(insertItem, params);
    if (!result.changes) throw new Error('보관 위치를 찾을 수 없어요.');
    return item;
  }

  const imageId = randomUUID();
  const saved = await copyItemPhoto(photo, imageId);
  try {
    await db.withExclusiveTransactionAsync(async (transaction) => {
      const result = await transaction.runAsync(insertItem, params);
      if (!result.changes) throw new Error('보관 위치를 찾을 수 없어요.');
      await transaction.runAsync(
        insertImage,
        imageId, item.id, saved.relativePath, photo.mimeType ?? null, saved.size, now,
      );
    });
    return { ...item, photoPath: saved.relativePath };
  } catch (error) {
    discardItemPhoto(saved.file);
    throw error;
  }
}

export async function createItems(folderId: string, drafts: ItemDraft[]) {
  const items = drafts.map(({ name, note, photo, extraPhotos = [] }) => ({
    id: randomUUID(), name: name.trim(), note: note?.trim() || null, photo, extraPhotos,
  }));
  if (!items.length || items.some(({ name }) => !name)) throw new Error('물건 이름을 입력해 주세요.');

  const db = await getStorage();
  const photos: { itemId: string; imageId: string; slot: PhotoSlot; mimeType?: string | null; saved: Awaited<ReturnType<typeof copyItemPhoto>> }[] = [];
  const now = new Date().toISOString();
  try {
    for (const item of items) {
      const slots: [PhotoSlot, SelectedPhoto | undefined][] = [
        ['main', item.photo], ...item.extraPhotos.map((photo): [PhotoSlot, SelectedPhoto] => ['extra', photo]),
      ];
      for (const [slot, photo] of slots) {
        if (!photo) continue;
        const imageId = randomUUID();
        photos.push({ itemId: item.id, imageId, slot, mimeType: photo.mimeType, saved: await copyItemPhoto(photo, imageId) });
      }
    }
    await db.withExclusiveTransactionAsync(async (transaction) => {
      for (const item of items) {
        const result = await transaction.runAsync(insertItem, item.id, item.name, item.note, now, now, folderId);
        if (!result.changes) throw new Error('보관 위치를 찾을 수 없어요.');
      }
      for (const photo of photos) {
        await transaction.runAsync(
          insertPhoto(photo.slot), photo.imageId, photo.itemId, photo.saved.relativePath,
          photo.mimeType ?? null, photo.saved.size, now,
        );
      }
    });
  } catch (error) {
    photos.forEach(({ saved }) => discardItemPhoto(saved.file));
    throw error;
  }
}
