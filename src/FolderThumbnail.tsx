import { useAppLanguage } from "./AppLanguage";
import { Image, StyleSheet, View } from 'react-native';

import { colors } from './theme';

import { itemPhotoUri } from './itemPhotoFiles';
import { storageIconForCover } from './placeCovers';
import StorageIconView from './StorageIconView';

export default function FolderThumbnail({ name, coverPath }: { name: string; coverPath?: string | null }) {
  const { t } = useAppLanguage();
  if (coverPath?.startsWith('place-covers/')) {
    return (
      <Image
        accessible={false}
        accessibilityLabel={t("photo_of", name)}
        source={{ uri: itemPhotoUri(coverPath) }}
        resizeMode="cover"
        style={styles.thumbnail}
      />
    );
  }
  return (
    <View style={styles.thumbnail}>
      <StorageIconView icon={storageIconForCover(coverPath)} />
    </View>
  );
}

const styles = StyleSheet.create({
  thumbnail: {
    width: 48, height: 48, borderRadius: 12, backgroundColor: colors.primarySoft,
    alignItems: 'center', justifyContent: 'center',
  },
});
