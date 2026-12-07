import { useAppLanguage } from "./AppLanguage";
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { colors } from './theme';

function formatDate(formatter: Intl.DateTimeFormat, value?: string) {
  if (!value) return;
  const date = new Date(value);
  if (!Number.isNaN(date.getTime())) return formatter.format(date);
}

export default function ItemDates({ createdAt, updatedAt, stacked = false }: {
  createdAt?: string;
  updatedAt?: string;
  stacked?: boolean;
}) {
  const { t, language } = useAppLanguage();
  const formatter = new Intl.DateTimeFormat(language, { year: 'numeric', month: 'numeric', day: 'numeric' });
  const { fontScale } = useWindowDimensions();
  const created = formatDate(formatter, createdAt);
  const updated = updatedAt !== createdAt ? formatDate(formatter, updatedAt) : undefined;
  if (!created && !updated && !stacked) return null;
  return (
    <View style={stacked ? { minHeight: Math.ceil(17 * fontScale) * 2 + 2, gap: 2 } : styles.dates}>
      {created && <Text style={styles.text} numberOfLines={stacked ? 1 : undefined}>{t("added", created)}</Text>}
      {updated && <Text style={styles.text} numberOfLines={stacked ? 1 : undefined}>{t("updated", updated)}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  dates: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 2 },
  text: { color: colors.muted, fontSize: 12, lineHeight: 17 },
});
