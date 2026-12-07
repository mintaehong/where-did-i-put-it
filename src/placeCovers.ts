import type { SelectedPhoto } from './itemPhotoFiles';

export const placeIcons = [
  { id: 'home', name: "home_3" },
  { id: 'office', name: "office" },
  { id: 'school', name: "school" },
  { id: 'warehouse', name: "storage_unit" },
  { id: 'car', name: "car" },
  { id: 'workshop', name: "workshop" },
] as const;

export type PlaceIcon = typeof placeIcons[number]['id'];
export type PlaceCover = { icon: PlaceIcon } | { photo: SelectedPhoto };

export const storageIcons = [
  { id: 'desk', name: "desk" },
  { id: 'drawer', name: "drawer" },
  { id: 'room', name: "room" },
  { id: 'wardrobe', name: "closet" },
  { id: 'shelf', name: "shelf" },
  { id: 'cabinet', name: "cabinet" },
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
