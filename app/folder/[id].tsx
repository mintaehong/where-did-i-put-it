import { Link, useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import DeleteFolderAction from '../../src/DeleteFolderAction';
import LocationContents from '../../src/LocationContents';
import FolderCoverSheet from '../../src/FolderCoverSheet';
import FolderThumbnail from '../../src/FolderThumbnail';
import EditableName from '../../src/EditableName';
import ItemSearch, { ItemSearchOverlay, useLocationSearch } from '../../src/ItemSearch';
import { getFolderPath, renameFolder } from '../../src/db/folders';
import { colors, screenStyles } from '../../src/theme';

export default function FolderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <FolderView key={id} id={id} />;
}

function FolderView({ id }: { id: string }) {
  const router = useRouter();
  const navigation = useNavigation();
  const search = useLocationSearch();
  const [result, setResult] = useState<{
    id: string;
    path: Awaited<ReturnType<typeof getFolderPath>> | null;
  }>();

  useFocusEffect(useCallback(() => {
    let active = true;
    getFolderPath(id).then(
      (path) => {
        if (active) setResult({ id, path });
      },
      () => {
        if (active) setResult({ id, path: null });
      },
    );
    return () => {
      active = false;
    };
  }, [id]));

  const current = result?.path?.at(-1);
  const parent = result?.path?.at(-2);

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={screenStyles.content} keyboardShouldPersistTaps="handled"
        scrollEnabled={!search.query} onScroll={search.onScroll} scrollEventThrottle={16}>
        {!result || result.id !== id ? (
          <ActivityIndicator accessibilityLabel="보관 장소 불러오는 중" />
        ) : current && result.path ? (
          <>
            <View style={styles.path}>
              {result.path.slice(0, -1).map((folder, index) => (
                <View key={folder.id} style={styles.segment}>
                  <Link
                    dismissTo
                    href={index === 0
                      ? { pathname: '/storage', params: { locationId: folder.id } }
                      : { pathname: '/folder/[id]', params: { id: folder.id } }}
                    style={styles.ancestor}
                  >
                    {folder.name}
                  </Link>
                  <Text accessible={false} importantForAccessibility="no" style={screenStyles.body}>›</Text>
                </View>
              ))}
              <Text style={screenStyles.body}>{current.name}</Text>
            </View>
            <LocationTitle key={`title-${id}`} id={id} name={current.name} coverPath={current.coverPath} onCoverSaved={parent ? (coverPath) => {
              setResult((previous) => previous?.id === id && previous.path
                ? { id, path: previous.path.map((folder) => folder.id === id ? { ...folder, coverPath } : folder) }
                : previous);
            } : undefined} onDeleted={parent ? () => {
              if (!navigation.isFocused()) return;
              router.dismissTo(result.path?.length === 2
                ? { pathname: '/storage', params: { locationId: parent.id } }
                : { pathname: '/folder/[id]', params: { id: parent.id } });
            } : undefined}>
              <EditableName id={id} name={current.name} inputLabel="새 폴더 이름" persistName={renameFolder} onSaved={(name) => {
                setResult((previous) => previous?.id === id && previous.path
                  ? { id, path: previous.path.map((folder) => folder.id === id ? { ...folder, name } : folder) }
                  : previous);
              }} />
            </LocationTitle>
            <ItemSearch locationName={current.name} input={search.input} onChangeInput={search.onChangeInput}
              onLayout={search.onSearchLayout} />
            <View style={search.query ? styles.dimmedContents : undefined}>
              <LocationContents key={id} id={id} name={current.name} />
            </View>
          </>
        ) : (
          <Text style={screenStyles.body}>
            {result.path === null ? '보관 장소를 불러오지 못했어요.' : '보관 장소를 찾을 수 없어요.'}
          </Text>
        )}
      </ScrollView>
      {current && search.query !== '' && (
        <ItemSearchOverlay locationId={current.id} query={search.query} top={search.resultsTop} />
      )}
    </View>
  );
}

function LocationTitle({ id, name, coverPath, children, onCoverSaved, onDeleted }: {
  id: string;
  name: string;
  coverPath?: string | null;
  children: ReactNode;
  onCoverSaved?: (coverPath: string) => void;
  onDeleted?: () => void;
}) {
  const [editingCover, setEditingCover] = useState(false);

  return (
    <View style={styles.titleSection}>
      <View style={styles.titleRow}>
        {onCoverSaved ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="대표 이미지 변경"
            onPress={() => setEditingCover(true)}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <FolderThumbnail name={name} coverPath={coverPath} />
            <View style={styles.editBadge} accessible={false} importantForAccessibility="no-hide-descendants">
              <Text style={styles.editSymbol}>↻</Text>
            </View>
          </Pressable>
        ) : <FolderThumbnail name={name} coverPath={coverPath} />}
        <View style={styles.title}>{children}</View>
        {onDeleted && <DeleteFolderAction key={id} id={id} name={name} coverPath={coverPath} onDeleted={onDeleted} />}
      </View>
      {editingCover && onCoverSaved && (
        <FolderCoverSheet
          folderId={id}
          coverPath={coverPath}
          onClose={() => setEditingCover(false)}
          onSaved={(nextPath) => {
            onCoverSaved(nextPath);
            setEditingCover(false);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  dimmedContents: { opacity: 0.69 },
  path: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 },
  segment: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '100%' },
  ancestor: { color: '#2D6654', flexShrink: 1, fontSize: 16, paddingVertical: 10, textDecorationLine: 'underline' },
  titleSection: { gap: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.65 },
  editBadge: {
    position: 'absolute', right: -3, bottom: -3, width: 20, height: 20, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  editSymbol: { color: '#69511B', fontSize: 14, fontWeight: '700' },
});
