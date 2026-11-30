import type { SelectedPhoto } from './itemPhotoFiles';

export const placeIcons = [
  { id: 'home', name: '집' },
  { id: 'office', name: '회사' },
  { id: 'school', name: '학교' },
  { id: 'warehouse', name: '창고' },
  { id: 'car', name: '차' },
  { id: 'workshop', name: '작업실' },
] as const;

export type PlaceIcon = typeof placeIcons[number]['id'];
export type PlaceCover = { icon: PlaceIcon } | { photo: SelectedPhoto };

export const storageIcons = [
  { id: 'desk', name: '책상' },
  { id: 'drawer', name: '서랍' },
  { id: 'room', name: '방' },
  { id: 'wardrobe', name: '옷장' },
  { id: 'shelf', name: '선반' },
  { id: 'cabinet', name: '수납장' },
] as const;

export type StorageIcon = typeof storageIcons[number]['id'];
export type FolderCover = { icon: StorageIcon } | { photo: SelectedPhoto };

export function storageIconForCover(path?: string | null): StorageIcon {
  return storageIcons.find(({ id }) => path === `icon:${id}`)?.id ?? 'drawer';
}

export function placeIconForCover(path?: string | null): PlaceIcon {
  if (path === 'preset:home') return 'home';
  if (path === 'preset:office') return 'office';
  return placeIcons.find(({ id }) => path === `icon:${id}`)?.id ?? 'warehouse';
}
