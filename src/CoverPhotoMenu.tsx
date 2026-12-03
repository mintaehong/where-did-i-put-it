import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { Image, Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from './theme';

export function useCoverPhotoMenu() {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ bottom: number; right: number }>();
  const host = useRef<ComponentRef<typeof View>>(null);
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const close = useCallback(() => setOpen(false), []);

  function positionPhotoMenu() {
    host.current?.measureInWindow((left, top, width, height) => {
      anchor.current?.measureInWindow((rowLeft, rowTop, rowWidth) => {
        setPosition({
          bottom: Math.max(0, top + height - rowTop + 4),
          right: Math.max(0, left + width - rowLeft - rowWidth),
        });
      });
    });
  }

  return {
    host, anchor, open, position,
    reposition: positionPhotoMenu,
    show: () => {
      Keyboard.dismiss();
      positionPhotoMenu();
      setOpen(true);
    },
    close,
  };
}

type PhotoMenu = ReturnType<typeof useCoverPhotoMenu>;

export function CoverPhotoRow({ menu, photoUri, disabled, photoLabel = '선택한 사진' }: {
  menu: PhotoMenu;
  photoUri?: string;
  disabled: boolean;
  photoLabel?: string;
}) {
  return (
    <View ref={menu.anchor} collapsable={false} style={[styles.photoRow, photoUri && styles.selectedPhotoRow]}>
      {photoUri && (
        <View style={styles.photoSelection}>
          <Image
            accessible
            accessibilityLabel={photoLabel}
            source={{ uri: photoUri }}
            style={styles.photoPreview}
          />
          <Text style={styles.photoLabel}>대표 사진</Text>
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={photoUri ? '대표 사진 변경' : '사진을 대표 이미지로 사용'}
        accessibilityState={{ expanded: menu.open }}
        disabled={disabled}
        onPress={menu.show}
        style={[styles.photoAction, !photoUri && styles.choosePhotoAction]}
      >
        <Text style={styles.photoActionLabel}>{photoUri ? '사진 변경' : '＋  사진을 대표 이미지로 사용'}</Text>
      </Pressable>
    </View>
  );
}

export function CoverPhotoOverlay({ menu, onChoose }: { menu: PhotoMenu; onChoose: (source: 'camera' | 'album') => void }) {
  if (!menu.open) return null;
  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal onAccessibilityEscape={menu.close}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="사진 메뉴 닫기"
        style={StyleSheet.absoluteFill}
        onPress={menu.close}
      />
      <View style={[styles.photoMenu, menu.position]}>
        <Pressable accessibilityRole="button" style={styles.photoOption} onPress={() => onChoose('camera')}>
          <Text style={styles.photoLabel}>사진 찍기</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={styles.photoOption} onPress={() => onChoose('album')}>
          <Text style={styles.photoLabel}>앨범에서 선택</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  photoRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46,
    borderRadius: 12, borderWidth: 1, borderColor: '#EDE1C8', backgroundColor: '#FFF9ED',
  },
  selectedPhotoRow: { backgroundColor: colors.primarySoft, borderColor: '#A17A22' },
  photoSelection: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 8 },
  photoPreview: { width: 36, height: 36, borderRadius: 8, backgroundColor: colors.primarySoft },
  photoLabel: { color: colors.text, fontSize: 14, flexShrink: 1 },
  photoAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  choosePhotoAction: { flex: 1 },
  photoActionLabel: { color: '#69511B', fontSize: 14, fontWeight: '700' },
  photoMenu: {
    position: 'absolute', right: 20, bottom: 100, minWidth: 160, maxWidth: '90%', padding: 4,
    borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    elevation: 5, shadowColor: colors.text, shadowOpacity: 0.15, shadowRadius: 10, shadowOffset: { width: 0, height: 4 },
  },
  photoOption: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 6 },
});
