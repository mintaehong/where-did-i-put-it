import { StyleSheet, View } from 'react-native';

import type { PlaceIcon, StorageIcon } from './placeCovers';

type Shape = readonly [left: number, top: number, width: number, height: number, outline?: true, rotation?: string];

const shapes: Record<StorageIcon | PlaceIcon, readonly Shape[]> = {
  home: [[6, 13, 20, 14, true], [3, 9, 16, 1.5, undefined, '-38deg'], [13, 9, 16, 1.5, undefined, '38deg'], [13, 19, 6, 8, true]],
  office: [[7, 3, 18, 25, true], [11, 8, 3, 3], [18, 8, 3, 3], [11, 14, 3, 3], [18, 14, 3, 3], [13, 21, 6, 7, true]],
  school: [[4, 13, 24, 14, true], [11, 8, 10, 19, true], [15, 3, 2, 5], [16, 3, 6, 2], [7, 17, 3, 3], [22, 17, 3, 3], [14, 21, 4, 6, true]],
  warehouse: [[4, 12, 24, 15, true], [2, 8, 16, 1.5, undefined, '-26deg'], [14, 8, 16, 1.5, undefined, '26deg'], [9, 16, 14, 11, true], [10, 20, 12, 1.5], [10, 23, 12, 1.5]],
  car: [
    [7, 7, 18, 8, true], [4, 14, 24, 9, true],
    [6, 22, 4, 4], [22, 22, 4, 4], [8, 17, 3, 2], [21, 17, 3, 2],
  ],
  workshop: [
    [6, 4, 20, 12, true], [10, 7, 2, 5], [14, 7, 2, 2], [18, 8, 4, 2],
    [3, 18, 26, 2], [6, 20, 2, 7], [24, 20, 2, 7], [7, 24, 18, 1.5],
  ],
  desk: [[3, 9, 26, 3], [6, 12, 2, 14], [24, 12, 2, 14], [16, 12, 8, 8, true], [18, 15, 4, 1.5]],
  drawer: [[4, 5, 24, 22, true], [5, 15, 22, 1.5], [13, 10, 6, 2], [13, 20, 6, 2]],
  room: [[7, 3, 18, 25, true], [11, 7, 10, 20, true], [17, 17, 2, 2], [5, 27, 22, 2]],
  wardrobe: [[4, 3, 24, 25, true], [15, 4, 2, 22], [11, 14, 2, 5], [19, 14, 2, 5]],
  shelf: [[5, 4, 2, 24], [25, 4, 2, 24], [5, 5, 22, 2], [5, 15, 22, 2], [5, 25, 22, 2], [10, 9, 5, 6, true], [17, 19, 6, 6, true]],
  cabinet: [[4, 8, 24, 18, true], [15, 9, 2, 16], [11, 15, 2, 4], [19, 15, 2, 4], [7, 25, 2, 4], [23, 25, 2, 4]],
};

export default function StorageIconView({ icon }: { icon: StorageIcon | PlaceIcon }) {
  return (
    <View style={styles.canvas} accessible={false} importantForAccessibility="no-hide-descendants">
      {shapes[icon].map(([left, top, width, height, outline, rotation], index) => (
        <View key={index} style={[
          styles.shape, outline ? styles.outline : styles.fill, { left, top, width, height },
          rotation && { transform: [{ rotate: rotation }] },
        ]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: { width: 32, height: 32 },
  shape: { position: 'absolute' },
  outline: { borderWidth: 1.5, borderColor: '#69511B', borderRadius: 2 },
  fill: { backgroundColor: '#69511B', borderRadius: 1 },
});
