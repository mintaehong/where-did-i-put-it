import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { colors } from './theme';

const dateFormatter = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric', month: 'numeric', day: 'numeric',
});

function formatDate(value?: string) {
  if (!value) return;
  const date = new Date(value);
  if (!Number.isNaN(date.getTime())) return dateFormatter.format(date);
}

export default function ItemDates({ createdAt, updatedAt, stacked = false }: {
  createdAt?: string;
  updatedAt?: string;
  stacked?: boolean;
}) {
  const { fontScale } = useWindowDimensions();
  const created = formatDate(createdAt);
  const updated = updatedAt !== createdAt ? formatDate(updatedAt) : undefined;
  if (!created && !updated && !stacked) return null;
  return (
    <View style={stacked ? { minHeight: Math.ceil(17 * fontScale) * 2 + 2, gap: 2 } : styles.dates}>
      {created && <Text style={styles.text} numberOfLines={stacked ? 1 : undefined}>등록일 {created}</Text>}
      {updated && <Text style={styles.text} numberOfLines={stacked ? 1 : undefined}>수정일 {updated}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  dates: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 2 },
  text: { color: colors.muted, fontSize: 12, lineHeight: 17 },
});
