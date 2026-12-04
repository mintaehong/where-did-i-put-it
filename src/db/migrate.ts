import type { SQLiteDatabase } from 'expo-sqlite';

export async function migrateDatabase(db: SQLiteDatabase) {
  await db.execAsync('PRAGMA foreign_keys = ON');
  await db.withTransactionAsync(async () => {
    const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    if (version?.user_version === 11) return;
    if (!version || ![0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].includes(version.user_version)) {
      throw new Error('지원하지 않는 보관함 데이터베이스 버전입니다.');
    }

    if (version.user_version === 0) await createFolders(db);
    if (version.user_version < 2) await createItems(db);
    if (version.user_version < 3) await db.execAsync(`
      CREATE TABLE item_images (
        id TEXT PRIMARY KEY NOT NULL,
        item_id TEXT NOT NULL UNIQUE REFERENCES items(id) ON DELETE CASCADE,
        relative_path TEXT NOT NULL,
        mime_type TEXT,
        byte_size INTEGER NOT NULL CHECK (byte_size > 0),
        created_at TEXT NOT NULL
      );
    `);
    if (version.user_version < 4) await db.execAsync('ALTER TABLE folders ADD COLUMN cover_path TEXT;');
    if (version.user_version < 5) await db.execAsync('ALTER TABLE items ADD COLUMN is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1));');
    if (version.user_version === 6) await db.execAsync('ALTER TABLE item_extra_images RENAME TO item_extra_images_v6;');
    if (version.user_version < 7) await db.execAsync(`
      CREATE TABLE item_extra_images (
        id TEXT PRIMARY KEY NOT NULL,
        item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
        relative_path TEXT NOT NULL,
        mime_type TEXT,
        byte_size INTEGER NOT NULL CHECK (byte_size > 0),
        created_at TEXT NOT NULL
      );
      CREATE INDEX idx_item_extra_images_item_id ON item_extra_images(item_id);
    `);
    if (version.user_version === 6) await db.execAsync(`
      INSERT INTO item_extra_images (id, item_id, relative_path, mime_type, byte_size, created_at)
        SELECT id, item_id, relative_path, mime_type, byte_size, created_at FROM item_extra_images_v6;
      DROP TABLE item_extra_images_v6;
    `);
    if (version.user_version < 8) await db.execAsync(`
      ALTER TABLE folders ADD COLUMN layout_x REAL CHECK (layout_x BETWEEN 0 AND 1);
      ALTER TABLE folders ADD COLUMN layout_y REAL CHECK (layout_y >= 0);
    `);
    if (version.user_version < 9) await db.execAsync(`
      ALTER TABLE folders ADD COLUMN layout_width REAL CHECK (layout_width > 0);
      ALTER TABLE folders ADD COLUMN layout_height REAL CHECK (layout_height > 0);
    `);
    if (version.user_version < 10) await db.execAsync('ALTER TABLE folders ADD COLUMN layout_outline TEXT;');
    await db.execAsync(`
      ALTER TABLE folders ADD COLUMN floor_number INTEGER NOT NULL DEFAULT 1 CHECK (floor_number >= 1);
      CREATE TABLE folder_floors (
        parent_id TEXT NOT NULL REFERENCES folders(id) ON DELETE CASCADE,
        floor_number INTEGER NOT NULL CHECK (floor_number > 1),
        layout_outline TEXT,
        PRIMARY KEY (parent_id, floor_number)
      );
      PRAGMA user_version = 11;
    `);
  });
}

async function createItems(db: SQLiteDatabase) {
  await db.execAsync(`
      CREATE TABLE items (
        id TEXT PRIMARY KEY NOT NULL,
        folder_id TEXT NOT NULL REFERENCES folders(id) ON DELETE RESTRICT,
        name TEXT NOT NULL CHECK (length(trim(name)) > 0),
        note TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX idx_items_folder_id ON items(folder_id);
  `);
}

async function createFolders(db: SQLiteDatabase) {
  await db.execAsync(`
      CREATE TABLE folders (
        id TEXT PRIMARY KEY NOT NULL,
        parent_id TEXT REFERENCES folders(id) ON DELETE RESTRICT,
        name TEXT NOT NULL CHECK (length(trim(name)) > 0),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX idx_folders_parent_id ON folders(parent_id);
    `);

  const now = new Date().toISOString();
  await db.runAsync(
    'INSERT INTO folders (id, parent_id, name, created_at, updated_at) VALUES (?, NULL, ?, ?, ?)',
    '7a86e378-2fc3-44d1-abbc-ebd474135339',
    '우리 집',
    now,
    now,
  );
}
