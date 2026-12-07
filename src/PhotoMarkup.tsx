import { useAppLanguage, type MessageKey } from "./AppLanguage";
import { useRef, useState } from 'react';
import { Image, Modal, Platform, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ColoredPhotoStroke, PhotoPenColor, PhotoStroke } from './itemPhotoFiles';
import { colors, screenStyles } from './theme';

type Size = { width: number; height: number };
const pens = {
  red: { label: "red", ink: '#FF3D39' },
  yellow: { label: "yellow", ink: '#FFD400' },
  black: { label: "black", ink: '#171717' },
} satisfies Record<PhotoPenColor, { label: MessageKey; ink: string }>;
const penColors = ['red', 'yellow', 'black'] as const;

export function fitPhoto({ width, height }: Size, ratio: number): Size {
  const imageWidth = Math.min(width, height * ratio);
  return { width: imageWidth, height: imageWidth / ratio };
}

export function PhotoInk({ strokes, width, height }: { strokes: PhotoStroke[] } & Size) {
  const thickness = Math.max(2, Math.min(width, height) * 0.015);
  return (
    <View pointerEvents="none" accessible={false} style={[styles.ink, { width, height, marginTop: -height / 2 }]}>
      {strokes.map((stroke, strokeIndex) => {
        const points = Array.isArray(stroke) ? stroke : stroke.points;
        const ink = Array.isArray(stroke) ? pens.red.ink : pens[stroke.color]?.ink ?? pens.red.ink;
        return points.map((point, pointIndex) => {
          const previous = points[pointIndex - 1] ?? point;
          const dx = (point.x - previous.x) * width;
          const dy = (point.y - previous.y) * height;
          const length = Math.hypot(dx, dy) + thickness;
          return (
            <View key={`${strokeIndex}-${pointIndex}`} style={[styles.line, {
              backgroundColor: ink, width: length, height: thickness, borderRadius: thickness / 2,
              left: (point.x + previous.x) * width / 2 - length / 2,
              top: (point.y + previous.y) * height / 2 - thickness / 2,
              transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
            }]} />
          );
        });
      })}
    </View>
  );
}

export default function PhotoMarkup({ uri, initial, onCancel, onDone }: {
  uri: string; initial?: PhotoStroke[]; onCancel: () => void; onDone: (strokes: PhotoStroke[]) => void;
}) {
  const { t } = useAppLanguage();
  const [frame, setFrame] = useState<Size>({ width: 0, height: 0 });
  const [ratio, setRatio] = useState<number>();
  const [failed, setFailed] = useState(false);
  const [pen, setPen] = useState<PhotoPenColor>('red');
  const [strokes, setStrokes] = useState(initial ?? []);
  const [drawing, setDrawing] = useState<ColoredPhotoStroke>();
  const current = useRef<ColoredPhotoStroke | undefined>(undefined);
  const size = fitPhoto(frame, ratio ?? 1);
  const insets = useSafeAreaInsets();
  const isIOS = Platform.OS === 'ios';

  function draw(event: GestureResponderEvent, start = false) {
    if (!ratio || !size.width || !size.height) return;
    const { locationX, locationY } = event.nativeEvent;
    const point = {
      x: Math.max(0, Math.min(1, locationX / size.width)),
      y: Math.max(0, Math.min(1, locationY / size.height)),
    };
    if (start) {
      current.current = { color: pen, points: [point] };
    } else {
      const stroke = current.current;
      const last = stroke?.points.at(-1);
      if (!stroke || !last || stroke.points.length >= 400 || Math.hypot(point.x - last.x, point.y - last.y) < 0.004) return;
      current.current = { ...stroke, points: [...stroke.points, point] };
    }
    setDrawing(current.current);
  }

  function finishStroke() {
    const stroke = current.current;
    current.current = undefined;
    setDrawing(undefined);
    if (stroke) setStrokes((previous) => [...previous, stroke]);
  }

  return (
    <Modal animationType="fade" presentationStyle="fullScreen" onRequestClose={onCancel}>
      <SafeAreaView
        edges={isIOS ? ['left', 'right'] : ['top', 'left', 'right', 'bottom']}
        style={[styles.screen, isIOS && { paddingTop: insets.top, paddingBottom: insets.bottom }]}
      >
        <Text accessibilityRole="header" style={[screenStyles.sectionHeading, styles.heading]}>{t("draw_on_photo")}</Text>
        <View testID="photo-markup-frame" style={styles.canvas} onLayout={({ nativeEvent }) => setFrame(nativeEvent.layout)}>
          <View testID="photo-markup-surface" style={size} onStartShouldSetResponder={() => Boolean(ratio) && !failed && strokes.length < 50}
            onResponderGrant={(event) => draw(event, true)} onResponderMove={(event) => draw(event)}
            onResponderRelease={finishStroke} onResponderTerminate={() => { current.current = undefined; setDrawing(undefined); }}>
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <Image accessibilityLabel={t("photo_to_mark_up")} source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="contain"
                onLoad={({ nativeEvent: { source } }) => {
                  if (source.width > 0 && source.height > 0) setRatio(source.width / source.height);
                }} onError={() => setFailed(true)} />
              <PhotoInk strokes={drawing ? [...strokes, drawing] : strokes} {...size} />
            </View>
          </View>
          {failed && <Text accessibilityRole="alert" style={styles.error}>{t("couldnt_load_the_photo")}</Text>}
        </View>
        <View style={styles.palette}>
          {penColors.map((color) => (
            <Pressable key={color} accessibilityRole="button" accessibilityLabel={t(pens[color].label)}
              accessibilityState={{ selected: pen === color }} onPress={() => setPen(color)}
              style={[styles.penButton, pen === color && styles.selectedPen]}>
              <View style={[styles.swatch, { backgroundColor: pens[color].ink }]} />
            </Pressable>
          ))}
        </View>
        <View style={styles.toolbar}>
          <Pressable accessibilityRole="button" onPress={onCancel} style={styles.action}><Text style={styles.label}>{t("cancel")}</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={!strokes.length} onPress={() => setStrokes((previous) => previous.slice(0, -1))} style={styles.action}>
            <Text style={[styles.label, !strokes.length && styles.disabled]}>{t("undo")}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={!ratio || failed} onPress={() => onDone(strokes)} style={[styles.action, styles.done]}>
            <Text style={[styles.label, (!ratio || failed) && styles.disabled]}>{t("done")}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  heading: { textAlign: 'center', paddingVertical: 12 },
  palette: { flexDirection: 'row', justifyContent: 'center', paddingTop: 6, gap: 8 },
  penButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  selectedPen: { borderColor: colors.text },
  swatch: { width: 24, height: 24, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.muted },
  toolbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 8, paddingBottom: 20, gap: 6 },
  action: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8 },
  done: { borderRadius: 10, backgroundColor: colors.primary },
  label: { color: colors.text, fontSize: 15, fontWeight: '700' },
  canvas: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#24211F' },
  ink: { position: 'absolute', alignSelf: 'center', top: '50%', overflow: 'hidden' },
  line: { position: 'absolute' },
  disabled: { opacity: 0.4 },
  error: { color: colors.surface, padding: 12 },
});
