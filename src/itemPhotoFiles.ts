import { Directory, File, Paths } from 'expo-file-system';
import { randomUUID } from 'expo-crypto';

type PhotoPoint = { x: number; y: number };
export type PhotoPenColor = 'red' | 'yellow' | 'black';
export type ColoredPhotoStroke = { color: PhotoPenColor; points: PhotoPoint[] };
export type PhotoStroke = PhotoPoint[] | ColoredPhotoStroke;
export type SelectedPhoto = { uri: string; fileName?: string | null; mimeType?: string | null; marks?: PhotoStroke[] };

function markupFile(file: File) {
  return new File(`${file.uri}.markup.json`);
}

export async function readPhotoMarks(relativePath: string): Promise<PhotoStroke[]> {
  const file = markupFile(new File(Paths.document, relativePath));
  if (!file.exists) return [];
  const marks: PhotoStroke[] = JSON.parse(await file.text());
  return Array.isArray(marks) ? marks : [];
}

export async function savePhotoMarks(relativePath: string, marks: PhotoStroke[]) {
  const photo = new File(Paths.document, relativePath);
  if (!photo.exists) throw new Error('사진 파일을 찾을 수 없어요.');
  const markup = markupFile(photo);
  if (!marks.length) {
    if (markup.exists) markup.delete();
    return;
  }

  const temp = new File(`${markup.uri}.${randomUUID()}.tmp`);
  try {
    temp.create();
    await temp.write(JSON.stringify(marks));
    await temp.move(markup, { overwrite: true });
  } catch (error) {
    discardItemPhoto(temp);
    throw error;
  }
}

export function itemPhotoUri(relativePath: string) {
  return new File(Paths.document, relativePath).uri;
}

export async function copyItemPhoto(photo: SelectedPhoto, id: string, directory: 'images' | 'place-covers' = 'images') {
  const source = new File(photo.uri);
  const extension = /\.[a-z0-9]{1,8}$/i.exec(source.name)?.[0]
    ?? /\.[a-z0-9]{1,8}$/i.exec(photo.fileName ?? '')?.[0] ?? '';
  const relativePath = `${directory}/${id}${extension.toLowerCase()}`;
  new Directory(Paths.document, directory).create({ idempotent: true, intermediates: true });
  const file = new File(Paths.document, relativePath);
  try {
    await source.copy(file);
    if (!file.size) throw new Error('사진 파일을 읽을 수 없어요.');
    if (photo.marks?.length) {
      const markup = markupFile(file);
      markup.create();
      await markup.write(JSON.stringify(photo.marks));
    }
    return { file, relativePath, size: file.size };
  } catch (error) {
    discardItemPhoto(file);
    throw error;
  }
}

export function discardItemPhoto(photo: File | string) {
  try {
    const file = typeof photo === 'string' ? new File(Paths.document, photo) : photo;
    const markup = markupFile(file);
    if (markup.exists) markup.delete();
    if (file.exists) file.delete();
  } catch (error) {
    console.warn('임시 사진을 정리하지 못했어요.', error);
  }
}

export function discardStoredItemPhoto(relativePath: string) {
  if (/^images\/[a-f0-9-]+(?:\.[a-z0-9]{1,8})?$/i.test(relativePath)) {
    discardItemPhoto(relativePath);
  }
}
