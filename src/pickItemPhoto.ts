import { launchCameraAsync, launchImageLibraryAsync, requestCameraPermissionsAsync } from 'expo-image-picker';

import type { MessageKey, Translate } from './AppLanguage';

class PhotoPickerError extends Error {
  constructor(readonly key: MessageKey) {
    super(key);
  }
}

export function photoPickerMessage(error: unknown, t: Translate) {
  return t(error instanceof PhotoPickerError ? error.key : 'couldnt_open_the_photo');
}

export async function pickItemPhoto(source: 'camera' | 'album') {
  if (source === 'camera') {
    const permission = await requestCameraPermissionsAsync();
    if (!permission.granted) {
      throw new PhotoPickerError(permission.canAskAgain
        ? 'allow_camera_access_to_take_a_photo'
        : 'allow_camera_access_in_your_phone_settings');
    }
  }

  try {
    const pick = source === 'camera' ? launchCameraAsync : launchImageLibraryAsync;
    const result = await pick({ mediaTypes: ['images'], exif: false });
    return result.canceled ? undefined : result.assets[0];
  } catch {
    throw new PhotoPickerError(source === 'camera'
      ? 'couldnt_open_the_camera_try_again'
      : 'couldnt_open_the_photo_library_try_again');
  }
}
