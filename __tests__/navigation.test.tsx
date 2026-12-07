import { File, Paths } from 'expo-file-system';
import { launchCameraAsync, launchImageLibraryAsync, PermissionStatus, requestCameraPermissionsAsync } from 'expo-image-picker';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { Keyboard, Platform, StyleSheet } from 'react-native';

import RootLayout from '../app/_layout';
import AskScreen from '../app/ask';
import { features } from '../src/features';
import FavoritesScreen from '../app/favorites';
import FolderScreen from '../app/folder/[id]';
import HomeScreen from '../app/index';
import ItemScreen from '../app/item/[id]';
import NewItemScreen from '../app/item/new';
import RecentScreen from '../app/recent';
import NewPlaceScreen from '../app/place/new';
import StorageScreen from '../app/storage';
import LanguageScreen from '../app/language';
import SettingsScreen from '../app/settings';
import { readPhotoMarks, savePhotoMarks } from '../src/itemPhotoFiles';
import { createChildFolder, createRootFolder, deleteChildFolder, deleteRootFolder, listChildFolders, listFolderFloors, listRootChildFolders, listRootFolders, renameFolder, saveFolderLayouts, updateFolderCover } from '../src/db/folders';
import { askForItems, attachItemPhoto, createItem, createItems, deleteItem, getItemDetails, listFavoriteItems, listItems, listRecentItems, listRecentItemsByLocation, moveItem, removeItemPhoto, renameItem, replaceItemPhoto, saveItemNote, searchItems, setItemFavorite } from '../src/db/items';

jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('../src/db/items', () => ({
  createItem: jest.fn(),
  createItems: jest.fn(),
  attachItemPhoto: jest.fn(),
  replaceItemPhoto: jest.fn(),
  removeItemPhoto: jest.fn(),
  deleteItem: jest.fn(),
  moveItem: jest.fn(),
  getItemDetails: jest.fn(),
  setItemFavorite: jest.fn(async () => {}),
  searchItems: jest.fn(),
  askForItems: jest.fn(),
  renameItem: jest.fn(),
  saveItemNote: jest.fn(),
  listItems: jest.fn(async () => []),
  listRecentItemsByLocation: jest.fn(async () => []),
  listRecentItems: jest.fn(),
  listFavoriteItems: jest.fn(),
}));
jest.mock('expo-image-picker', () => ({
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
  PermissionStatus: { GRANTED: 'granted', DENIED: 'denied' },
}));
jest.mock('../src/itemPhotoFiles', () => ({
  itemPhotoUri: (path: string) => `file:///documents/${path}`,
  readPhotoMarks: jest.fn(async () => []),
  savePhotoMarks: jest.fn(async () => {}),
}));

beforeEach(() => {
  const options = new Intl.DateTimeFormat().resolvedOptions();
  jest.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ ...options, locale: 'ko-KR' });
});

afterEach(() => {
  const preference = new File(Paths.document, 'app-language.txt');
  if (preference.exists) preference.delete();
  jest.restoreAllMocks();
});

test('English applies across settings, home and storage while preserving saved names', async () => {
  jest.mocked(listRootFolders).mockResolvedValue([{ id: 'home', name: '우리 집' }]);
  await renderRouter({
    _layout: RootLayout,
    index: HomeScreen,
    settings: SettingsScreen,
    language: LanguageScreen,
    storage: StorageScreen,
  }, { initialUrl: '/language' });

  await fireEvent.press(await screen.findByRole('radio', { name: 'English' }));
  expect(screen.getByRole('radio', { name: 'English', checked: true })).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: 'System default' })).toBeOnTheScreen();
  expect(new File(Paths.document, 'app-language.txt').textSync()).toBe('en');

  await act(() => { router.replace('/settings'); });
  expect(await screen.findByRole('button', { name: 'Contact us' })).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('tab', { name: 'Home' }));
  expect(await screen.findByRole('header', { name: 'Where Did I Put It?' })).toBeOnTheScreen();
  expect(await screen.findByRole('link', { name: 'Open 우리 집' })).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('tab', { name: 'Storage' }));
  expect(await screen.findByPlaceholderText('Find items in 우리 집')).toBeOnTheScreen();
});

test('홈에서 자주 찾는 물건을 열고 별표를 해제하면 목록에서 사라진다', async () => {
  const home = { id: 'home', name: '우리 집' };
  const passport = { id: 'passport', name: '여권', photoPath: null, folderId: 'home', path: [home] };
  jest.mocked(listRootFolders).mockResolvedValue([home]);
  jest.mocked(listFavoriteItems).mockResolvedValueOnce([passport]).mockResolvedValueOnce([]);
  jest.mocked(listRecentItems).mockResolvedValueOnce([
    passport,
    { id: 'pen', name: '볼펜', photoPath: null, folderId: 'office', path: [{ id: 'office', name: '회사' }] },
  ]);
  jest.mocked(getItemDetails).mockResolvedValueOnce({ ...passport, note: null, isFavorite: 1 });
  await renderRouter({ index: HomeScreen, favorites: FavoritesScreen, recent: RecentScreen, 'item/[id]': ItemScreen, 'item/new': NewItemScreen });

  await fireEvent.press(screen.getByRole('link', { name: '물건 추가' }));
  expect(screen).toHavePathname('/item/new');
  await fireEvent.changeText(await screen.findByLabelText('물건 이름'), '여권');
  expect(screen.getByRole('button', { name: '물건 저장' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: '보관 위치 선택' }));
  await fireEvent.press(await screen.findByRole('button', { name: '우리 집' }));
  await fireEvent.press(screen.getByRole('button', { name: '이 위치 선택' }));
  expect(screen.getByRole('button', { name: '물건 저장' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: '목록에 물건 추가' }));
  expect(screen.getByRole('button', { name: '물건 저장' })).toBeEnabled();
  await act(() => router.back());
  await fireEvent.press(screen.getByRole('link', { name: '최근 물건' }));
  expect(screen).toHavePathname('/recent');
  expect(await screen.findByRole('link', { name: /여권/ })).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: '우리 집' })).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: '회사' })).toBeOnTheScreen();
  await act(() => router.back());

  await fireEvent.press(screen.getByRole('link', { name: '자주 찾는 물건' }));
  expect(screen).toHavePathname('/favorites');
  await fireEvent.press(await screen.findByRole('link', { name: /여권/ }));
  expect(screen).toHavePathname('/item/passport');
  await fireEvent.press(await screen.findByRole('button', { name: '자주 찾는 물건에서 해제' }));
  await act(() => router.back());
  expect(await screen.findByText('아직 자주 찾는 물건이 없어요.')).toBeOnTheScreen();
});

test('카메라 권한을 요청하고 촬영한 사진과 메모를 함께 저장한다', async () => {
  jest.mocked(listRootFolders).mockResolvedValue([{ id: 'home', name: '우리 집' }]);
  const asset = { uri: 'file:///cache/camera.jpg', width: 100, height: 100 };
  jest.mocked(requestCameraPermissionsAsync)
    .mockResolvedValueOnce({ granted: false, status: PermissionStatus.DENIED, canAskAgain: true, expires: 'never' })
    .mockResolvedValueOnce({ granted: true, status: PermissionStatus.GRANTED, canAskAgain: true, expires: 'never' });
  jest.mocked(launchCameraAsync).mockResolvedValue({ canceled: false, assets: [asset] });
  jest.mocked(createItem).mockResolvedValue({ id: 'camera-item', name: '시계', photoPath: 'images/camera.jpg' });
  await renderRouter({ storage: StorageScreen, 'item/new': NewItemScreen }, { initialUrl: '/storage' });

  await fireEvent.press(await screen.findByRole('button', { name: '물건 추가' }));
  expect(screen).toHavePathname('/item/new');
  await fireEvent.changeText(await screen.findByLabelText('물건 이름'), '시계');
  expect(screen.queryByLabelText('물건 메모')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: '목록에 물건 추가' }));
  await fireEvent.press(screen.getByRole('button', { name: '시계' }));
  await fireEvent.changeText(screen.getByLabelText('물건 메모'), '검은 파우치 안');
  await fireEvent.press(screen.getByRole('button', { name: '사진 찍기' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/카메라 권한/);
  expect(launchCameraAsync).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: '사진 찍기' }));
  expect(await screen.findByLabelText('선택한 사진')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '위치 이동' }));
  expect(await screen.findByRole('button', { name: '우리 집, 현재 보관 위치' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '안방 하위 위치 펼치기' }));
  expect(screen.getByRole('button', { name: '옷장' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: '이 위치 선택' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: '안방' }));
  expect(screen.getByRole('button', { name: '안방', selected: true })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: '옷장' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '이 위치 선택' }));
  expect(screen.getByText('우리 집 › 안방')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '물건 저장' }));
  expect(createItem).toHaveBeenCalledWith('bedroom', '시계', { photo: asset, note: '검은 파우치 안' });
  expect(moveItem).not.toHaveBeenCalled();
  expect(screen).toHavePathname('/storage');
});

let mockBedroomName = '안방';

beforeEach(() => {
  mockBedroomName = '안방';
  features.ask = false;
});

jest.mock('../src/db/folders', () => ({
  listRootFolders: jest.fn(),
  listFolderTree: jest.fn(async () => [
    { id: 'home', name: '우리 집', parentId: null },
    { id: 'bedroom', name: mockBedroomName, parentId: 'home' },
    { id: 'closet', name: '옷장', parentId: 'bedroom' },
    { id: 'office', name: '회사', parentId: null },
  ]),
  listRootChildFolders: jest.fn(async () => []),
  listFolderFloors: jest.fn(async () => [{ number: 1, outline: null }]),
  createChildFolder: jest.fn(),
  updateFolderCover: jest.fn(),
  createRootFolder: jest.fn(),
  deleteChildFolder: jest.fn(),
  deleteRootFolder: jest.fn(),
  saveFolderLayouts: jest.fn(),
  renameFolder: jest.fn(async (_id: string, name: string) => { mockBedroomName = name; }),
  listChildFolders: jest.fn(async (id: string) => id === 'home' ? [{ id: 'bedroom', name: mockBedroomName }] : []),
  getFolderPath: async (id: string) => {
    const path = [
      { id: 'home', name: '우리 집' },
      { id: 'bedroom', name: mockBedroomName },
      { id: 'closet', name: '옷장', coverPath: 'place-covers/closet.jpg' },
    ];
    if (id === 'warehouse') return [{ id, name: '창고' }];
    return path.slice(0, path.findIndex((folder) => folder.id === id) + 1);
  },
}));

test('선택한 장소에 하위 폴더를 사진과 함께 저장하고 목록에 표시한다', async () => {
  jest.mocked(listRootFolders).mockResolvedValue([{ id: 'home', name: '우리 집' }]);
  const photo = { uri: 'file:///cache/closet.jpg', width: 100, height: 100 };
  jest.mocked(launchImageLibraryAsync).mockResolvedValueOnce({ canceled: false, assets: [photo] });
  const closet = { id: 'closet', name: '옷장', coverPath: 'place-covers/closet.jpg' };
  jest.mocked(createChildFolder).mockResolvedValue(closet);
  await renderRouter({ storage: StorageScreen }, { initialUrl: '/storage' });

  await fireEvent.press(await screen.findByRole('tab', { name: '안쪽 공간 1' }));
  await fireEvent.press(screen.getByRole('button', { name: '보관 공간 목록 보기' }));
  await fireEvent.press(await screen.findByRole('button', { name: '공간 추가' }));
  expect(screen).toHavePathname('/storage');
  expect(screen.getByRole('header', { name: '공간 추가' })).toBeOnTheScreen();
  const input = await screen.findByLabelText('공간 이름');
  expect(screen.getByRole('button', { name: '공간 저장' })).toBeDisabled();
  await fireEvent.changeText(input, '  옷장  ');
  expect(screen.getByRole('button', { name: '공간 저장' })).toBeDisabled();
  expect(screen.getByRole('button', { name: '책상' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: '앨범에서 선택' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: '사진을 대표 이미지로 사용' }));
  expect(screen.getByRole('button', { name: '사진 찍기' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '사진 메뉴 닫기' }));
  expect(screen.queryByRole('button', { name: '앨범에서 선택' })).toBeNull();
  expect(screen.getByLabelText('공간 이름')).toHaveProp('value', '  옷장  ');
  await fireEvent.press(screen.getByRole('button', { name: '사진을 대표 이미지로 사용' }));
  await fireEvent.press(screen.getByRole('button', { name: '앨범에서 선택' }));
  expect(await screen.findByLabelText('선택한 사진')).toBeOnTheScreen();
  jest.mocked(listChildFolders).mockResolvedValueOnce([
    { ...closet, firstChildName: '서랍', secondChildName: '선반', childCount: 4,
      firstItemName: '모자', secondItemName: '장갑', itemCount: 3 },
  ]);
  await fireEvent.press(screen.getByRole('button', { name: '공간 저장' }));

  expect(createChildFolder).toHaveBeenCalledTimes(1);
  expect(createChildFolder).toHaveBeenCalledWith('home', '옷장', { photo });
  expect(screen).toHavePathname('/storage');
  expect(screen.queryByRole('header', { name: '공간 추가' })).toBeNull();
  const closetRow = await screen.findByRole('link', { name: '옷장' });
  expect(within(closetRow).getByLabelText('옷장 사진')).toHaveProp('source', { uri: 'file:///documents/place-covers/closet.jpg' });
  expect(within(closetRow).getByText('서랍 · 선반')).toBeOnTheScreen();
  expect(within(closetRow).getByText('외 2곳')).toBeOnTheScreen();
  expect(within(closetRow).getByText('모자 · 장갑')).toBeOnTheScreen();
  expect(within(closetRow).getByText('외 1개')).toBeOnTheScreen();
});

test('크기가 다른 층의 배치도를 전환해도 미리보기 높이와 배율이 유지된다', async () => {
  jest.mocked(listRootFolders).mockResolvedValueOnce([{ id: 'home', name: '우리 집' }]);
  jest.mocked(listChildFolders).mockResolvedValueOnce([
    { id: 'bedroom', name: '안방' }, { id: 'study', name: '서재', floorNumber: 2 },
  ]);
  const outline = (width: number, height: number) => JSON.stringify({ width, height, cutWidth: 0, cutHeight: 0 });
  jest.mocked(listFolderFloors).mockResolvedValueOnce([
    { number: 1, outline: outline(220, 180) }, { number: 2, outline: outline(520, 680) },
  ]);
  await renderRouter({ storage: StorageScreen }, { initialUrl: '/storage' });
  await fireEvent.press(await screen.findByRole('tab', { name: '안쪽 공간 2' }));
  const frame = screen.getByTestId('layout-preview-frame');
  await fireEvent(frame, 'layout', { nativeEvent: { layout: { width: 260 } } });
  const firstHeight = StyleSheet.flatten(frame.props.style).height;
  const firstBoard = StyleSheet.flatten(screen.getByTestId('layout-preview-board').props.style);
  expect(firstBoard.width).toBe(220);
  expect(screen.getByRole('link', { name: '안방' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '2층' }));
  const secondBoard = StyleSheet.flatten(screen.getByTestId('layout-preview-board').props.style);
  expect(secondBoard.width).toBe(520);
  expect(secondBoard.transform).toEqual(firstBoard.transform);
  expect(StyleSheet.flatten(frame.props.style).height).toBe(firstHeight);
  expect(screen.getByRole('link', { name: '서재' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '배치도 확대' }));
  const zoomedBoard = StyleSheet.flatten(screen.getByTestId('layout-preview-board').props.style);
  expect(zoomedBoard.transform[0].scale).toBeCloseTo(secondBoard.transform[0].scale * 1.5);
  expect(StyleSheet.flatten(frame.props.style).height).toBe(firstHeight);
  expect(screen.getByTestId('layout-preview-horizontal-scroll')).toHaveProp('scrollEnabled', true);
  expect(screen.getByTestId('layout-preview-vertical-scroll')).toHaveProp('scrollEnabled', true);
  await fireEvent.press(screen.getByRole('button', { name: '1층' }));
  expect(StyleSheet.flatten(screen.getByTestId('layout-preview-board').props.style).transform).toEqual(zoomedBoard.transform);
  await fireEvent.press(screen.getByRole('button', { name: '배치도 축소' }));
  expect(screen.queryByTestId('layout-preview-horizontal-scroll')).toBeNull();
  expect(StyleSheet.flatten(screen.getByTestId('layout-preview-board').props.style).transform).toEqual(firstBoard.transform);
});

test('배치 편집에서 층을 추가하고 여러 층의 편집을 함께 저장한다', async () => {
  jest.mocked(listRootFolders).mockResolvedValueOnce([{ id: 'home', name: '우리 집' }]);
  jest.mocked(listFolderFloors).mockResolvedValueOnce([{ number: 1, outline: null }]);
  jest.mocked(saveFolderLayouts).mockClear();
  jest.mocked(saveFolderLayouts).mockResolvedValueOnce(undefined);
  await renderRouter({ storage: StorageScreen }, { initialUrl: '/storage' });

  await fireEvent.press(await screen.findByRole('tab', { name: '안쪽 공간 1' }));
  expect(screen.getByRole('link', { name: '안방' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: '층 추가' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: '배치 편집' }));
  const width = () => Number(StyleSheet.flatten(screen.getByTestId('layout-edit-board').props.style).width);
  const widen = () => fireEvent(screen.getByLabelText('오른쪽 벽'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
  await widen();
  const firstWidth = width();
  await fireEvent.press(screen.getByRole('button', { name: '층 추가' }));
  expect(await screen.findByRole('button', { name: '2층', selected: true })).toBeOnTheScreen();
  expect(screen.getAllByRole('button', { name: /^[12]층$/ }).map((button) => button.props.accessibilityLabel))
    .toEqual(['2층', '1층']);
  expect(screen.queryByLabelText('안방')).toBeNull();
  await widen();
  await widen();
  const secondWidth = width();
  await fireEvent.press(screen.getByRole('button', { name: '1층' }));
  expect(width()).toBe(firstWidth);
  expect(screen.getByLabelText('안방')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '2층' }));
  expect(width()).toBe(secondWidth);
  expect(saveFolderLayouts).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: '완료' }));
  expect(saveFolderLayouts).toHaveBeenLastCalledWith('home', [
    expect.objectContaining({ floorNumber: 1, outline: expect.objectContaining({ width: firstWidth }) }),
    expect.objectContaining({ floorNumber: 2, positions: [], outline: expect.objectContaining({ width: secondWidth }) }),
  ], [2], [], []);
  await fireEvent.press(screen.getByRole('button', { name: '배치 편집' }));
  await fireEvent.press(screen.getByRole('button', { name: '층 추가' }));
  expect(screen.getByRole('button', { name: '3층', selected: true })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '취소' }));
  expect(screen.queryByRole('button', { name: '3층' })).toBeNull();
  expect(saveFolderLayouts).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button', { name: '1층' }));
  expect(screen.getByRole('link', { name: '안방' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '2층' }));
  await fireEvent.press(screen.getByRole('button', { name: '공간 추가' }));
  expect(await screen.findByText('2층에 추가')).toBeOnTheScreen();
});

test('선택한 공간을 다른 층으로 옮겨도 완료 전에는 저장하지 않는다', async () => {
  jest.mocked(listRootFolders).mockResolvedValueOnce([{ id: 'home', name: '우리 집' }]);
  jest.mocked(listFolderFloors).mockResolvedValueOnce([{ number: 1, outline: null }, { number: 2, outline: null }]);
  jest.mocked(saveFolderLayouts).mockClear();
  await renderRouter({ storage: StorageScreen }, { initialUrl: '/storage' });
  await fireEvent.press(await screen.findByRole('tab', { name: '안쪽 공간 1' }));

  async function moveBedroom() {
    await fireEvent.press(screen.getByRole('button', { name: '배치 편집' }));
    expect(screen.getByText('옮길 층 · 안방')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '2층으로 이동' }));
    expect(screen.getByRole('button', { name: '2층', selected: true })).toBeOnTheScreen();
    expect(screen.getByLabelText('안방')).toHaveProp('accessibilityState', { selected: true });
    expect(saveFolderLayouts).not.toHaveBeenCalled();
  }

  await moveBedroom();
  await fireEvent.press(screen.getByRole('button', { name: '취소' }));
  expect(screen.getByRole('button', { name: '1층', selected: true })).toBeOnTheScreen();
  expect(screen.getByRole('link', { name: '안방' })).toBeOnTheScreen();
  await moveBedroom();
  await fireEvent.press(screen.getByRole('button', { name: '완료' }));
  expect(saveFolderLayouts).toHaveBeenCalledWith('home', [
    expect.objectContaining({ floorNumber: 1, positions: [] }),
    expect.objectContaining({ floorNumber: 2, positions: [expect.objectContaining({ id: 'bedroom' })] }),
  ], [], [{ id: 'bedroom', fromFloor: 1, toFloor: 2 }], []);
  expect(screen.getByRole('link', { name: '안방' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '1층' }));
  expect(screen.queryByRole('link', { name: '안방' })).toBeNull();
});

test('층 삭제를 완료하면 위층의 공간과 배치도를 유지한 채 번호를 다시 매긴다', async () => {
  jest.mocked(listRootFolders).mockResolvedValueOnce([{ id: 'home', name: '우리 집' }]);
  jest.mocked(listChildFolders).mockResolvedValueOnce([
    { id: 'bedroom', name: '안방', floorNumber: 2 }, { id: 'study', name: '서재', floorNumber: 3 },
  ]);
  jest.mocked(listFolderFloors).mockResolvedValueOnce([1, 2, 3, 4].map((number) => ({
    number, outline: number === 3 ? JSON.stringify({ width: 380, height: 240, cutWidth: 0, cutHeight: 0 }) : null,
  })));
  jest.mocked(saveFolderLayouts).mockClear();
  jest.mocked(saveFolderLayouts).mockResolvedValueOnce(new Map([[3, 2], [4, 3]]));
  await renderRouter({ storage: StorageScreen }, { initialUrl: '/storage' });
  await fireEvent.press(await screen.findByRole('tab', { name: '안쪽 공간 2' }));

  await fireEvent.press(screen.getByRole('button', { name: '배치 편집' }));
  expect(screen.queryByRole('button', { name: '1층 삭제' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: '4층' }));
  await fireEvent.press(screen.getByRole('button', { name: '4층 삭제' }));
  expect(screen.getByRole('header', { name: '4층을 삭제할까요?' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '삭제' }));
  expect(screen.queryByRole('button', { name: '4층' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: '취소' }));
  expect(screen.getByRole('button', { name: '4층' })).toBeOnTheScreen();
  expect(saveFolderLayouts).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole('button', { name: '배치 편집' }));
  await fireEvent.press(screen.getByRole('button', { name: '2층' }));
  await fireEvent.press(screen.getByRole('button', { name: '2층 삭제' }));
  expect(screen.getByRole('header', { name: '2층의 공간도 모두 삭제할까요?' })).toBeOnTheScreen();
  expect(screen.getByText(/하위 공간, 물건, 사진이 함께 삭제/)).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: '완료' })).toBeNull();
  expect(saveFolderLayouts).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: '취소' }));
  expect(screen.getByRole('button', { name: '2층', selected: true })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '2층 삭제' }));
  await fireEvent.press(screen.getByRole('button', { name: '삭제' }));
  expect(screen.queryByRole('button', { name: '4층' })).toBeNull();
  expect(saveFolderLayouts).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: '2층' }));
  expect(screen.getByLabelText('서재')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: '2층 삭제' })).toBeOnTheScreen();
  expect(StyleSheet.flatten(screen.getByTestId('layout-edit-board').props.style).width).toBe(380);
  await fireEvent.press(screen.getByRole('button', { name: '완료' }));
  expect(saveFolderLayouts).toHaveBeenCalledWith('home', [], [], [], [{ floorNumber: 2, folderIds: ['bedroom'] }]);
  expect(screen.getByRole('tab', { name: '안쪽 공간 1' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: '2층', selected: true })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: '4층' })).toBeNull();
  expect(screen.getByRole('link', { name: '서재' })).toBeOnTheScreen();
  expect(StyleSheet.flatten(screen.getByTestId('layout-preview-board').props.style).width).toBe(380);
});

test('축소 상태에서도 오른쪽과 아래쪽 벽 손잡이 양쪽을 누를 수 있는 여백이 있다', async () => {
  jest.mocked(listRootFolders).mockResolvedValueOnce([{ id: 'home', name: '우리 집' }]);
  jest.mocked(listChildFolders).mockResolvedValueOnce([]);
  jest.mocked(listFolderFloors).mockResolvedValueOnce([{ number: 1, outline: JSON.stringify({ width: 320, height: 220, cutWidth: 0, cutHeight: 0 }) }]);
  await renderRouter({ storage: StorageScreen }, { initialUrl: '/storage' });
  await fireEvent.press(await screen.findByRole('tab', { name: '안쪽 공간 0' }));
  await fireEvent.press(screen.getByRole('button', { name: '배치 편집' }));
  await fireEvent.press(screen.getByRole('button', { name: '배치도 축소' }));
  const board = screen.getByTestId('layout-edit-board');
  const frame = screen.getByTestId('layout-edit-touch-frame');
  const right = within(frame).getByLabelText('오른쪽 벽');
  const bottom = within(frame).getByLabelText('아래 벽');
  expect(within(board).queryByLabelText('오른쪽 벽')).toBeNull();
  expect(within(board).queryByLabelText('아래 벽')).toBeNull();

  for (const { grip, position, size, delta } of [
    { grip: right, position: 'left', size: 'width', delta: { pageX: 120, pageY: 100 } },
    { grip: bottom, position: 'top', size: 'height', delta: { pageX: 100, pageY: 120 } },
  ] as const) {
    const boardStyle = StyleSheet.flatten(board.props.style);
    const frameStyle = StyleSheet.flatten(frame.props.style);
    const hit = StyleSheet.flatten(grip.props.style);
    const edge = boardStyle[position] + boardStyle[size] * boardStyle.transform[0].scale;
    expect(hit[position] + hit[size] / 2).toBeCloseTo(edge);
    expect(hit[position] + hit[size]).toBeGreaterThan(edge);
    expect(hit[position] + hit[size]).toBeLessThanOrEqual(frameStyle[size] + 0.01);
    await fireEvent(grip, 'responderGrant', { nativeEvent: { pageX: 100, pageY: 100 } });
    expect(grip).toHaveProp('accessibilityState', { selected: true });
    await fireEvent(grip, 'responderRelease', { nativeEvent: delta });
    expect(StyleSheet.flatten(board.props.style)[size]).toBeGreaterThan(boardStyle[size]);
  }
});

test('왼쪽 벽을 반복해서 끌면 가이드만 움직이고 손을 뗄 때 배치가 바뀐다', async () => {
  jest.mocked(listRootFolders).mockResolvedValueOnce([{ id: 'home', name: '우리 집' }]);
  jest.mocked(listChildFolders).mockResolvedValueOnce([{ id: 'bedroom', name: '안방', layoutX: 0.5, layoutWidth: 100 }]);
  jest.mocked(listFolderFloors).mockResolvedValueOnce([{ number: 1, outline: JSON.stringify({ width: 320, height: 220, cutWidth: 0, cutHeight: 0 }) }]);
  await renderRouter({ storage: StorageScreen }, { initialUrl: '/storage' });
  await fireEvent.press(await screen.findByRole('tab', { name: '안쪽 공간 1' }));
  await fireEvent.press(screen.getByRole('button', { name: '배치 편집' }));
  const wall = screen.getByLabelText('왼쪽 벽');
  const board = screen.getByTestId('layout-edit-board');
  const point = (pageX: number) => ({ nativeEvent: { pageX, pageY: 100 } });
  const boardStyle = () => StyleSheet.flatten(board.props.style);
  const guideLeft = () => StyleSheet.flatten(screen.getByTestId('layout-outline-guide-line').props.style).left;
  const tileScreenX = () => boardStyle().left +
    StyleSheet.flatten(screen.getByLabelText('안방').parent?.props.style).left * boardStyle().transform[0].scale;
  let frame: ((time: number) => void) | undefined;
  const animation = jest.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((callback) => { frame = callback; return 1; });
  try {
    for (let attempt = 0; attempt < 8; attempt++) {
      const delta = attempt % 2 === 0 ? -12 : 12;
      const before = tileScreenX();
      const width = boardStyle().width;
      const grip = StyleSheet.flatten(wall.props.style);
      await fireEvent(wall, 'responderGrant', point(100));
      const guideStart = guideLeft();
      await fireEvent(wall, 'responderMove', point(100 + delta / 2));
      await act(() => { frame?.(16); });
      expect((guideLeft() - guideStart) * delta).toBeGreaterThan(0);
      expect(boardStyle().width).toBe(width);
      expect(StyleSheet.flatten(wall.props.style)).toEqual(grip);
      expect(tileScreenX()).toBeCloseTo(before);
      await fireEvent(wall, 'responderMove', point(100 + delta / 3));
      await fireEvent(wall, 'responderRelease', point(100 + delta));
      const finalWidth = boardStyle().width;
      expect((finalWidth - width) * delta).toBeLessThan(0);
      expect(screen.queryByTestId('layout-outline-guide-line')).toBeNull();
      await act(() => { frame?.(32); });
      expect(boardStyle().width).toBe(finalWidth);
      expect(screen.queryByTestId('layout-outline-guide-line')).toBeNull();
    }
  } finally {
    animation.mockRestore();
  }
  const beforeCancel = boardStyle().width;
  await fireEvent(wall, 'responderGrant', point(100));
  expect(screen.getByTestId('layout-outline-guide-line')).toBeOnTheScreen();
  await fireEvent(wall, 'responderTerminate');
  expect(boardStyle().width).toBe(beforeCancel);
  expect(screen.queryByTestId('layout-outline-guide-line')).toBeNull();
});

test('보관함에서 우리 집을 거치지 않고 안방을 연다', async () => {
  jest.mocked(listRootFolders).mockResolvedValue([{ id: 'home', name: '우리 집' }]);
  await renderRouter({
    _layout: RootLayout, index: HomeScreen, storage: StorageScreen, ask: AskScreen,
    'folder/[id]': FolderScreen, 'item/[id]': ItemScreen, 'item/new': NewItemScreen,
  });

  expect(screen.queryByRole('link', { name: '엄마에게 물어보기' })).toBeNull();
  expect(screen.queryByRole('tab', { name: '물어보기' })).toBeNull();
  await fireEvent.press(await screen.findByRole('link', { name: '우리 집' }));

  expect(screen).toHavePathname('/storage');
  await fireEvent.press(await screen.findByRole('tab', { name: '안쪽 공간 1' }));
  expect(screen.getByRole('button', { name: '보관 공간 배치도 보기', selected: true })).toBeOnTheScreen();
  expect(screen.getAllByRole('button', { name: /^보관 공간 (배치도|목록) 보기$/ }).map((button) => button.props.accessibilityLabel))
    .toEqual(['보관 공간 배치도 보기', '보관 공간 목록 보기']);
  await fireEvent.press(screen.getByRole('button', { name: '보관 공간 목록 보기' }));
  expect(screen.queryByRole('button', { name: /공간 정렬/ })).toBeNull();
  expect(screen.queryByRole('button', { name: '배치 편집' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: '보관 공간 배치도 보기' }));
  expect(screen.getByRole('button', { name: '보관 공간 배치도 보기', selected: true })).toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: '배치도' })).toBeNull();
  jest.mocked(saveFolderLayouts).mockResolvedValueOnce(undefined);
  await fireEvent.press(screen.getByRole('button', { name: '배치 편집' }));
  expect(screen.getByRole('header', { name: '배치 편집' })).toBeOnTheScreen();
  await fireEvent(screen.getByLabelText('안방'), 'accessibilityAction', { nativeEvent: { actionName: 'down' } });
  await fireEvent(screen.getByLabelText('안방'), 'accessibilityAction', { nativeEvent: { actionName: 'taller' } });
  expect(screen.getByText(/^\d+ × 96$/)).toBeOnTheScreen();
  expect(screen.queryByLabelText('높이')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: '완료' }));
  expect(saveFolderLayouts).toHaveBeenCalledWith('home', [expect.objectContaining({
    floorNumber: 1, positions: [{ id: 'bedroom', x: expect.closeTo(0.05), y: 16, width: expect.any(Number), height: 96 }],
  })], [], [], []);
  expect(screen.queryByRole('header', { name: '배치 편집' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: '배치 편집' }));
  expect(screen.getByText(/^\d+ × 96$/)).toBeOnTheScreen();
  await fireEvent(screen.getByLabelText('안방'), 'accessibilityAction', { nativeEvent: { actionName: 'up' } });
  expect(screen.getByLabelText('위쪽 벽')).toBeOnTheScreen();
  expect(screen.getByLabelText('왼쪽 위 모서리')).toBeOnTheScreen();
  expect(screen.getByLabelText('왼쪽 아래 모서리')).toBeOnTheScreen();
  const topWall = screen.getByLabelText('위쪽 벽');
  const tap = { nativeEvent: { pageX: 100, pageY: 100 } };
  await fireEvent(topWall, 'responderGrant', tap);
  await fireEvent(topWall, 'responderRelease', tap);
  expect(topWall).toHaveProp('accessibilityState', { selected: true });
  await fireEvent(screen.getByLabelText('안방'), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
  expect(screen.getByLabelText('안방')).toHaveProp('accessibilityState', { selected: true });
  expect(topWall).toHaveProp('accessibilityState', { selected: false });
  await fireEvent(screen.getByLabelText('왼쪽 벽'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
  const wall = screen.getByLabelText('오른쪽 벽');
  const board = screen.getByTestId('layout-edit-board');
  const startWidth = Number(StyleSheet.flatten(board.props.style).width);
  const fitTransform = StyleSheet.flatten(board.props.style).transform;
  const slider = screen.getByRole('adjustable', { name: '배치도 배율' });
  const sliderPoint = (locationX: number) => ({ nativeEvent: { locationX, pageX: locationX + 20 } });
  await fireEvent(slider, 'layout', { nativeEvent: { layout: { width: 240 } } });
  await fireEvent(slider, 'responderGrant', sliderPoint(228));
  await fireEvent(slider, 'responderMove', sliderPoint(12));
  await fireEvent(slider, 'responderRelease', sliderPoint(12));
  expect(slider).toHaveProp('accessibilityValue', { min: 45, max: 100, now: 45 });
  expect(StyleSheet.flatten(board.props.style).transform).not.toEqual(fitTransform);
  expect(Number(StyleSheet.flatten(board.props.style).width)).toBe(startWidth);
  const point = (pageX: number) => ({ nativeEvent: { pageX, pageY: 100 } });
  await fireEvent(wall, 'responderGrant', point(100));
  const rightGuideStart = StyleSheet.flatten(screen.getByTestId('layout-outline-guide-line').props.style).left;
  expect(wall).toHaveProp('accessibilityState', { selected: true });
  let frame: ((time: number) => void) | undefined;
  const animation = jest.spyOn(globalThis, 'requestAnimationFrame').mockImplementationOnce((callback) => {
    frame = callback;
    return 1;
  });
  try {
    await fireEvent(wall, 'responderMove', point(120));
    expect(frame).toBeDefined();
    await act(() => { frame?.(16); });
  } finally {
    animation.mockRestore();
  }
  expect(StyleSheet.flatten(screen.getByTestId('layout-outline-guide-line').props.style).left).toBeGreaterThan(rightGuideStart);
  expect(Number(StyleSheet.flatten(board.props.style).width)).toBe(startWidth);
  await fireEvent(wall, 'responderRelease', point(100));
  expect(Number(StyleSheet.flatten(board.props.style).width)).toBeCloseTo(startWidth);
  expect(wall).toHaveProp('accessibilityState', { selected: true });
  expect(topWall).toHaveProp('accessibilityState', { selected: false });
  await fireEvent(slider, 'responderGrant', sliderPoint(12));
  await fireEvent(slider, 'responderMove', sliderPoint(228));
  await fireEvent(slider, 'responderRelease', sliderPoint(228));
  expect(StyleSheet.flatten(board.props.style).transform).toEqual(fitTransform);
  await fireEvent.press(screen.getByRole('button', { name: '배치도 축소' }));
  expect(slider).toHaveProp('accessibilityValue', { min: 45, max: 100, now: 90 });
  await fireEvent.press(screen.getByRole('button', { name: '배치도 확대' }));
  expect(StyleSheet.flatten(board.props.style).transform).toEqual(fitTransform);
  await fireEvent(screen.getByLabelText('오른쪽 위 모서리'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
  await fireEvent(screen.getByLabelText('오른쪽 위 모서리'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
  await fireEvent(screen.getByLabelText('오른쪽 아래 모서리'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
  const widthBeforeShrink = Number(StyleSheet.flatten(board.props.style).width);
  await fireEvent(wall, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
  expect(Number(StyleSheet.flatten(board.props.style).width)).toBeCloseTo(widthBeforeShrink - 20);
  await fireEvent.press(screen.getByRole('button', { name: '완료' }));
  expect(saveFolderLayouts).toHaveBeenLastCalledWith('home', [{
    floorNumber: 1, positions: [expect.objectContaining({ id: 'bedroom', y: 0, height: 96 })], outline: {
      width: expect.any(Number), height: expect.any(Number), cutWidth: 0, cutHeight: 0,
      cuts: { topRight: { width: 20, height: 40 } },
    },
  }], [], [], []);
  await fireEvent.press(await screen.findByRole('link', { name: '안방' }));
  expect(screen).toHavePathname('/folder/bedroom');
  const title = await screen.findByRole('button', { name: '안방 이름 변경' });
  expect(screen.queryByLabelText('새 폴더 이름')).toBeNull();
  expect(screen.queryByRole('button', { name: '이름 저장' })).toBeNull();
  expect(screen.queryByRole('button', { name: '취소' })).toBeNull();
  await fireEvent.press(title);
  await fireEvent.press(screen.getByRole('button', { name: '취소' }));
  expect(screen.queryByLabelText('새 폴더 이름')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: '안방 이름 변경' }));
  await fireEvent.changeText(screen.getByLabelText('새 폴더 이름'), ' 침실 ');
  await fireEvent.press(screen.getByRole('button', { name: '이름 저장' }));
  expect(renameFolder).toHaveBeenCalledWith('bedroom', '침실');
  expect(await screen.findByRole('button', { name: '침실 이름 변경' })).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: '침실에 둔 물건' })).toBeOnTheScreen();
  await fireEvent.press(await screen.findByRole('tab', { name: '안쪽 공간 0' }));
  expect(screen.queryByRole('header', { name: '침실에 둔 물건' })).toBeNull();

  const closet = { id: 'closet', name: '옷장', coverPath: 'icon:wardrobe' };
  jest.mocked(createChildFolder).mockResolvedValue(closet);
  await fireEvent.press(await screen.findByRole('button', { name: '공간 추가' }));
  const locationName = await screen.findByLabelText('공간 이름');
  expect(screen.getByRole('button', { name: '공간 저장' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: '책상' }));
  expect(locationName).toHaveProp('value', '책상');
  await fireEvent.press(screen.getByRole('button', { name: '서랍' }));
  expect(locationName).toHaveProp('value', '서랍');
  await fireEvent.changeText(locationName, '내 옷장');
  await fireEvent.press(screen.getByRole('button', { name: '옷장' }));
  expect(screen.getByRole('button', { name: '옷장', selected: true })).toBeOnTheScreen();
  expect(locationName).toHaveProp('value', '내 옷장');
  await fireEvent.changeText(locationName, '옷장');
  jest.mocked(listChildFolders).mockResolvedValueOnce([closet]);
  await fireEvent.press(screen.getByRole('button', { name: '공간 저장' }));
  expect(createChildFolder).toHaveBeenCalledWith('bedroom', '옷장', { icon: 'wardrobe' });
  expect(screen).toHavePathname('/folder/bedroom');

  await fireEvent.press(await screen.findByRole('link', { name: '옷장' }));
  expect(screen).toHavePathname('/folder/closet');
  expect(await screen.findByRole('button', { name: '옷장 이름 변경' })).toBeOnTheScreen();
  expect(screen.getByLabelText('옷장 사진')).toHaveProp('source', { uri: 'file:///documents/place-covers/closet.jpg' });
  await fireEvent.press(screen.getByRole('button', { name: '대표 이미지 변경' }));
  expect(screen.getByRole('button', { name: '대표 이미지 저장' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: '선반' }));
  await fireEvent.press(screen.getByRole('button', { name: '대표 이미지 변경 닫기' }));
  expect(screen.getByLabelText('옷장 사진')).toBeOnTheScreen();
  expect(updateFolderCover).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: '대표 이미지 변경' }));
  await fireEvent.press(screen.getByRole('button', { name: '선반' }));
  jest.mocked(updateFolderCover).mockResolvedValueOnce('icon:shelf');
  await fireEvent.press(screen.getByRole('button', { name: '대표 이미지 저장' }));
  expect(updateFolderCover).toHaveBeenCalledWith('closet', { icon: 'shelf' }, 'child');
  expect(screen.queryByLabelText('옷장 사진')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: '대표 이미지 변경' }));
  expect(screen.getByRole('button', { name: '선반', selected: true })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '대표 이미지 변경 닫기' }));
  expect(screen.getByRole('link', { name: '우리 집' })).toBeOnTheScreen();

  const passport = { id: 'passport', name: '여권', photoPath: null };
  jest.mocked(createItem).mockResolvedValue(passport);
  await fireEvent.press(await screen.findByRole('button', { name: '물건 추가' }));
  expect(screen).toHavePathname('/item/new');
  expect(await screen.findByText('우리 집 › 침실 › 옷장')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: '물건 저장' })).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('물건 이름'), ' 여권 ');
  await fireEvent.press(screen.getByRole('button', { name: '목록에 물건 추가' }));
  jest.mocked(listItems).mockResolvedValueOnce([passport]);
  await fireEvent.press(screen.getByRole('button', { name: '물건 저장' }));
  expect(screen).toHavePathname('/folder/closet');
  expect(listItems).toHaveBeenCalledWith('closet');
  expect(createItem).toHaveBeenCalledWith('closet', '여권', { note: '' });
  expect(await screen.findByText('여권')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('link', { name: '침실' }));
  expect(screen).toHavePathname('/folder/bedroom');
  await act(() => router.back());
  expect(screen).toHavePathname('/storage');
  expect(await screen.findByRole('link', { name: '침실' })).toBeOnTheScreen();
});

test('앨범 사진을 미리 보고 물건과 함께 저장한다', async () => {
  jest.mocked(listRootFolders).mockResolvedValue([{ id: 'home', name: '우리 집' }]);
  const asset = { uri: 'file:///cache/photo.jpg', width: 100, height: 100, mimeType: 'image/jpeg' };
  jest.mocked(launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [asset] });
  const watch = { id: 'watch', name: '시계', photoPath: 'images/watch.jpg' };
  jest.mocked(createItem).mockResolvedValue(watch);
  await renderRouter({ storage: StorageScreen, 'item/new': NewItemScreen }, { initialUrl: '/storage' });

  await fireEvent.press(await screen.findByRole('button', { name: '물건 추가' }));
  await fireEvent.changeText(await screen.findByLabelText('물건 이름'), '시계');
  await fireEvent.press(screen.getByRole('button', { name: '목록에 물건 추가' }));
  await fireEvent.press(screen.getByRole('button', { name: '시계' }));
  await fireEvent.press(screen.getByRole('button', { name: /앨범에서 사진 추가/ }));
  expect(await screen.findByLabelText('선택한 사진')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '사진 제거' }));
  expect(screen.queryByLabelText('선택한 사진')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: /앨범에서 사진 추가/ }));
  const changePhoto = async () => {
    await fireEvent.press(screen.getByRole('button', { name: '사진 변경' }));
    const onDismiss = screen.getByTestId('photo-replacement-sheet').props.onDismiss;
    await fireEvent.press(screen.getByRole('button', { name: '앨범에서 사진 추가' }));
    if (Platform.OS === 'ios') await act(onDismiss);
  };
  jest.mocked(launchImageLibraryAsync).mockResolvedValueOnce({ canceled: true, assets: null });
  await changePhoto();
  expect(screen.getByLabelText('선택한 사진')).toHaveProp('source', { uri: asset.uri });
  const replacement = { ...asset, uri: 'file:///cache/replacement.jpg' };
  jest.mocked(launchImageLibraryAsync).mockResolvedValueOnce({ canceled: false, assets: [replacement] });
  await changePhoto();
  expect(screen.getByLabelText('선택한 사진')).toHaveProp('source', { uri: replacement.uri });
  jest.mocked(listItems).mockResolvedValueOnce([watch]);
  await fireEvent.press(screen.getByRole('button', { name: '물건 저장' }));

  expect(createItem).toHaveBeenCalledWith('home', '시계', { photo: replacement, note: '' });
  expect(await screen.findByLabelText('시계 사진')).toHaveProp('source', { uri: 'file:///documents/images/watch.jpg' });
});

test('사진 없는 물건의 상세에서 사진을 추가한다', async () => {
  const asset = { uri: 'file:///cache/passport.jpg', width: 100, height: 100 };
  jest.mocked(getItemDetails).mockResolvedValueOnce({
    id: 'passport', name: '여권', folderId: 'home', photoPath: null, path: [], note: null,
  });
  jest.mocked(launchImageLibraryAsync).mockResolvedValueOnce({ canceled: false, assets: [asset] });
  jest.mocked(attachItemPhoto).mockResolvedValueOnce('images/passport.jpg');
  await renderRouter({ 'item/[id]': ItemScreen }, { initialUrl: '/item/passport' });

  await fireEvent.press(await screen.findByRole('button', { name: '앨범에서 사진 추가' }));
  expect(await screen.findByLabelText('선택한 사진')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '사진 크게 보기' }));
  expect(screen.getByLabelText('확대 사진')).toHaveProp('source', { uri: asset.uri });
  await fireEvent.press(screen.getByRole('button', { name: '사진 크게 보기 닫기' }));
  await fireEvent.press(screen.getByRole('button', { name: '그리기' }));
  expect(screen.getByRole('header', { name: '사진에 그리기' })).toBeOnTheScreen();
  await fireEvent(screen.getByTestId('photo-markup-frame'), 'layout', { nativeEvent: { layout: { width: 100, height: 100 } } });
  await fireEvent(screen.getByLabelText('그릴 사진'), 'load', { nativeEvent: { source: { width: 100, height: 100 } } });
  const surface = screen.getByTestId('photo-markup-surface');
  expect(screen.getByRole('button', { name: '빨간색', selected: true })).toBeOnTheScreen();
  await fireEvent(surface, 'responderGrant', { nativeEvent: { locationX: 25, locationY: 25 } });
  await fireEvent(surface, 'responderMove', { nativeEvent: { locationX: 50, locationY: 50 } });
  await fireEvent(surface, 'responderRelease');
  await fireEvent.press(screen.getByRole('button', { name: '노란색' }));
  await fireEvent(surface, 'responderGrant', { nativeEvent: { locationX: 75, locationY: 75 } });
  await fireEvent(surface, 'responderRelease');
  await fireEvent.press(screen.getByRole('button', { name: '검은색' }));
  expect(screen.getByRole('button', { name: '검은색', selected: true })).toBeOnTheScreen();
  await fireEvent(surface, 'responderGrant', { nativeEvent: { locationX: 80, locationY: 80 } });
  await fireEvent(surface, 'responderRelease');
  await fireEvent.press(screen.getByRole('button', { name: /되돌리기/ }));
  await fireEvent(surface, 'responderGrant', { nativeEvent: { locationX: 90, locationY: 90 } });
  await fireEvent(surface, 'responderRelease');
  await fireEvent.press(screen.getByRole('button', { name: '완료' }));
  const red = [{ x: 0.25, y: 0.25 }, { x: 0.5, y: 0.5 }];
  const yellow = { color: 'yellow' as const, points: [{ x: 0.75, y: 0.75 }] };
  const black = { color: 'black' as const, points: [{ x: 0.9, y: 0.9 }] };
  jest.mocked(readPhotoMarks).mockResolvedValueOnce([red, yellow, black]);
  await fireEvent.press(screen.getByRole('button', { name: '사진 저장' }));
  expect(attachItemPhoto).toHaveBeenCalledWith('passport', {
    ...asset, marks: [{ color: 'red', points: red }, yellow, black],
  });
  expect(await screen.findByLabelText('여권 사진')).toHaveProp('source', { uri: 'file:///documents/images/passport.jpg' });
  expect(screen.queryByRole('button', { name: '사진 저장' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: '그리기' }));
  await fireEvent(screen.getByLabelText('그릴 사진'), 'load', { nativeEvent: { source: { width: 100, height: 100 } } });
  expect(screen.getByRole('button', { name: /되돌리기/ })).toBeEnabled();
  await fireEvent.press(screen.getByRole('button', { name: /되돌리기/ }));
  await fireEvent.press(screen.getByRole('button', { name: /되돌리기/ }));
  await fireEvent.press(screen.getByRole('button', { name: /되돌리기/ }));
  await fireEvent.press(screen.getByRole('button', { name: '완료' }));
  expect(savePhotoMarks).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: '사진 저장' }));
  expect(savePhotoMarks).toHaveBeenCalledWith('images/passport.jpg', []);
  const swipeToFirstPhoto = () => fireEvent(screen.getByTestId('item-photo-gallery'), 'momentumScrollEnd', {
    nativeEvent: { contentOffset: { x: 0 } },
  });
  await fireEvent.press(screen.getByRole('button', { name: '＋ 사진 추가' }));
  await swipeToFirstPhoto();
  expect(screen.queryByTestId('gallery-add-photo')).toBeNull();
  expect(screen.getByRole('button', { name: '＋ 사진 추가' })).toBeOnTheScreen();
  for (const [index, path] of ['images/detail-1.jpg', 'images/detail-2.jpg'].entries()) {
    jest.mocked(launchImageLibraryAsync).mockResolvedValueOnce({ canceled: false, assets: [asset] });
    jest.mocked(attachItemPhoto).mockResolvedValueOnce(path);
    await fireEvent.press(screen.getByRole('button', { name: '＋ 사진 추가' }));
    expect(screen.getByText('새 사진')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '사진 추가 취소' })).toBeOnTheScreen();
    const addPage = within(screen.getByTestId('gallery-add-photo'));
    await fireEvent.press(addPage.getByRole('button', { name: '앨범에서 사진 추가' }));
    expect(screen.getByRole('button', { name: '사진 추가 취소' })).toBeOnTheScreen();
    await swipeToFirstPhoto();
    expect(screen.getByLabelText('여권 사진')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '사진 추가 계속하기' }));
    expect(screen.getByLabelText('선택한 사진')).toHaveProp('source', { uri: asset.uri });
    await fireEvent.press(await screen.findByRole('button', { name: '사진 저장' }));
    expect(attachItemPhoto).toHaveBeenLastCalledWith('passport', asset, 'extra');
    expect(await screen.findByLabelText(`여권 추가 ${index + 1} 사진`)).toHaveProp('source', { uri: `file:///documents/${path}` });
  }
  expect(screen.getByText('3 / 3')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '이전 사진' }));
  expect(screen.getByText('2 / 3')).toBeOnTheScreen();
  expect(screen.getByLabelText('여권 추가 1 사진')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '이전 사진' }));
  expect(screen.getByLabelText('여권 사진')).toBeOnTheScreen();
});

test('상세에서 사진 교체를 취소하거나 저장한다', async () => {
  const asset = { uri: 'file:///cache/new.jpg', width: 100, height: 100 };
  jest.mocked(getItemDetails).mockResolvedValueOnce({
    id: 'watch', name: '시계', photoPath: 'images/old.jpg', folderId: 'home', path: [], note: null,
  });
  jest.mocked(launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [asset] });
  jest.mocked(replaceItemPhoto).mockResolvedValueOnce('images/new.jpg');
  await renderRouter({ 'item/[id]': ItemScreen }, { initialUrl: '/item/watch' });

  const chooseReplacement = async () => {
    await fireEvent.press(await screen.findByRole('button', { name: '사진 변경' }));
    expect(screen.getByRole('header', { name: '사진 변경' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/item/watch');
    expect(screen.getByLabelText('시계 사진')).toHaveProp('source', { uri: 'file:///documents/images/old.jpg' });
    const onDismiss = screen.getByTestId('photo-replacement-sheet').props.onDismiss;
    await fireEvent.press(screen.getByRole('button', { name: '앨범에서 사진 추가' }));
    if (Platform.OS === 'ios') await act(onDismiss);
    expect(await screen.findByLabelText('선택한 사진')).toBeOnTheScreen();
  };
  await chooseReplacement();
  await fireEvent.press(screen.getByRole('button', { name: '사진 선택 취소' }));
  expect(replaceItemPhoto).not.toHaveBeenCalled();
  expect(screen.getByLabelText('시계 사진')).toHaveProp('source', { uri: 'file:///documents/images/old.jpg' });

  await chooseReplacement();
  await fireEvent.press(screen.getByRole('button', { name: '사진 저장' }));
  expect(replaceItemPhoto).toHaveBeenCalledWith('watch', 'images/old.jpg', asset);
  expect(await screen.findByLabelText('시계 사진')).toHaveProp('source', { uri: 'file:///documents/images/new.jpg' });
});

test('상세에서 확인한 뒤 첨부 사진만 삭제한다', async () => {
  jest.mocked(getItemDetails).mockResolvedValueOnce({
    id: 'watch', name: '시계', photoPath: 'images/watch.jpg', folderId: 'home', note: null,
    path: [{ id: 'home', name: '우리 집' }],
  });
  jest.mocked(removeItemPhoto).mockResolvedValueOnce(undefined);
  await renderRouter({ 'item/[id]': ItemScreen }, { initialUrl: '/item/watch' });

  await fireEvent.press(await screen.findByRole('button', { name: '사진 삭제' }));
  expect(screen.getByRole('header', { name: '사진을 삭제할까요?' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '취소' }));
  expect(removeItemPhoto).not.toHaveBeenCalled();
  expect(screen.getByLabelText('시계 사진')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: '사진 삭제' }));
  await fireEvent.press(screen.getByRole('button', { name: '사진 삭제 확인' }));
  expect(removeItemPhoto).toHaveBeenCalledWith('watch', 'images/watch.jpg');
  expect(await screen.findByRole('button', { name: '사진 찍기' })).toBeOnTheScreen();
  expect(screen.queryByLabelText('시계 사진')).toBeNull();
  expect(screen.getByRole('button', { name: '시계 이름 변경' })).toBeOnTheScreen();
  expect(screen.getByText('우리 집')).toBeOnTheScreen();
});

test('물건 삭제를 확인하면 보관함 목록에서 사라진다', async () => {
  const item = { id: 'watch', name: '시계', photoPath: 'images/watch.jpg' };
  jest.mocked(listRootFolders).mockResolvedValue([{ id: 'home', name: '우리 집' }]);
  jest.mocked(listItems).mockResolvedValueOnce([item]);
  jest.mocked(getItemDetails).mockResolvedValueOnce({
    ...item, folderId: 'home', path: [{ id: 'home', name: '우리 집' }], note: null,
  });
  jest.mocked(deleteItem).mockResolvedValueOnce(undefined);
  await renderRouter({ storage: StorageScreen, 'item/[id]': ItemScreen }, { initialUrl: '/storage' });

  await fireEvent.press(await screen.findByRole('link', { name: '시계' }));
  await fireEvent.press(await screen.findByRole('button', { name: '물건 삭제' }));
  expect(screen.getByRole('header', { name: '시계 삭제할까요?' })).toBeOnTheScreen();
  expect(screen.getByText('첨부 사진도 함께 삭제돼요.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '취소' }));
  expect(deleteItem).not.toHaveBeenCalled();
  expect(screen).toHavePathname('/item/watch');

  await fireEvent.press(screen.getByRole('button', { name: '물건 삭제' }));
  await fireEvent.press(screen.getByRole('button', { name: '물건 삭제 확인' }));
  expect(deleteItem).toHaveBeenCalledWith('watch');
  expect(await screen.findByText('우리 집에 둔 물건이 아직 없어요.')).toBeOnTheScreen();
  expect(screen).toHavePathname('/storage');
  expect(screen.queryByRole('link', { name: '시계' })).toBeNull();
});

test('물건을 다른 보관 위치로 옮기면 경로와 양쪽 목록이 갱신된다', async () => {
  const home = { id: 'home', name: '우리 집' };
  const office = { id: 'office', name: '회사' };
  const item = { id: 'watch', name: '시계', photoPath: 'images/watch.jpg' };
  jest.mocked(listRootFolders).mockResolvedValue([home, office]);
  jest.mocked(listItems).mockResolvedValueOnce([item]);
  jest.mocked(getItemDetails).mockResolvedValueOnce({ ...item, folderId: home.id, path: [home], note: null });
  jest.mocked(moveItem).mockResolvedValueOnce(undefined);
  await renderRouter({ index: HomeScreen, storage: StorageScreen, 'item/[id]': ItemScreen });

  await fireEvent.press(await screen.findByRole('link', { name: '우리 집' }));
  await fireEvent.press(await screen.findByRole('link', { name: '시계' }));
  await fireEvent.press(await screen.findByRole('button', { name: '위치 이동' }));
  expect(screen.getByRole('button', { name: '여기로 옮기기' })).toBeDisabled();
  expect(await screen.findByRole('button', { name: '안방' })).toBeOnTheScreen();
  await fireEvent.press(await screen.findByRole('button', { name: '회사' }));
  await fireEvent.press(screen.getByRole('button', { name: '여기로 옮기기' }));

  expect(moveItem).toHaveBeenCalledWith('watch', 'office');
  expect(await screen.findByText('회사')).toBeOnTheScreen();
  expect(screen.getByLabelText('시계 사진')).toBeOnTheScreen();
  await act(() => router.back());
  expect(await screen.findByText('우리 집에 둔 물건이 아직 없어요.')).toBeOnTheScreen();
  await act(() => router.back());
  jest.mocked(listItems).mockResolvedValueOnce([item]);
  await fireEvent.press(await screen.findByRole('link', { name: '회사' }));
  expect(await screen.findByRole('link', { name: '시계' })).toBeOnTheScreen();
  expect(listItems).toHaveBeenLastCalledWith('office');
});

test('보관함에서 물건 이름 일부를 입력하면 바로 결과가 나오고 상세를 열 수 있다', async () => {
  const item = {
    id: 'sticker', name: '스티커', photoPath: null, folderId: 'closet',
    createdAt: '2026-11-25T12:00:00', updatedAt: '2026-11-27T12:00:00',
    path: [{ id: 'home', name: '우리 집' }, { id: 'closet', name: '옷장' }],
  };
  const officeItem = {
    id: 'office-sticker', name: '스티커 봉투', photoPath: 'images/office-sticker.jpg', folderId: 'office',
    path: [{ id: 'office', name: '회사' }],
  };
  jest.mocked(searchItems)
    .mockResolvedValueOnce([]).mockResolvedValueOnce([item])
    .mockResolvedValueOnce([officeItem]).mockResolvedValueOnce([item]);
  jest.mocked(getItemDetails).mockResolvedValueOnce({ ...item, note: null });
  jest.mocked(listRootFolders).mockResolvedValue([{ id: 'home', name: '우리 집' }, { id: 'office', name: '회사' }]);
  await renderRouter({ storage: StorageScreen, 'item/[id]': ItemScreen }, { initialUrl: '/storage' });

  const input = await screen.findByLabelText('우리 집에서 물건 찾기');
  expect(screen.queryByRole('button', { name: '물어보기' })).toBeNull();
  expect(screen.getByRole('tab', { name: '물건', selected: true })).toBeOnTheScreen();
  await fireEvent.press(await screen.findByRole('tab', { name: '안쪽 공간 1' }));
  expect(screen.getByRole('header', { name: '보관 공간' })).toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: '우리 집에 둔 물건' })).toBeNull();
  await fireEvent.press(screen.getByRole('tab', { name: '물건' }));
  await fireEvent.changeText(input, '없는 물건');
  expect(await screen.findByText('이 장소에서 찾는 물건이 없어요.')).toBeOnTheScreen();
  expect(screen.getByText('다른 이름으로 검색해 보세요.')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: '우리 집에 둔 물건' })).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: '안쪽 공간 1' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '검색어 지우기' }));
  expect(screen.getByRole('header', { name: '우리 집에 둔 물건' })).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: '안쪽 공간 1' })).toBeOnTheScreen();

  await fireEvent.changeText(input, ' 스티 ');
  expect(await screen.findByText('우리 집 › 옷장')).toBeOnTheScreen();
  expect(screen.getByText('등록일 2026. 11. 25.')).toBeOnTheScreen();
  expect(screen.getByText('수정일 2026. 11. 27.')).toBeOnTheScreen();
  expect(searchItems).toHaveBeenLastCalledWith('스티', 'home');
  await fireEvent.press(screen.getByRole('button', { name: '우리 집 장소 바꾸기' }));
  await fireEvent.press(screen.getByRole('button', { name: '회사' }));
  expect(screen.queryByText('우리 집 › 옷장')).toBeNull();
  const officeResult = await screen.findByRole('link', { name: /스티커 봉투/ });
  expect(within(officeResult).getByLabelText('스티커 봉투 사진', { includeHiddenElements: true }))
    .toHaveProp('source', { uri: 'file:///documents/images/office-sticker.jpg' });
  expect(searchItems).toHaveBeenLastCalledWith('스티', 'office');
  expect(screen.getByLabelText('회사에서 물건 찾기')).toHaveProp('placeholder', '회사에서 물건 찾기');
  await fireEvent.press(screen.getByRole('button', { name: '회사 장소 바꾸기' }));
  await fireEvent.press(screen.getByRole('button', { name: '우리 집' }));
  expect(await screen.findByText('우리 집 › 옷장')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('link', { name: /스티커/ }));
  expect(screen).toHavePathname('/item/sticker');
  expect(await screen.findByRole('button', { name: '스티커 이름 변경' })).toBeOnTheScreen();
  expect(screen.getByText('수정일 2026. 11. 27.')).toBeOnTheScreen();
});

test('안쪽 공간에서 검색하면 현재 공간을 기준으로 물건을 찾는다', async () => {
  const result = {
    id: 'watch', name: '손목시계', photoPath: null, folderId: 'closet',
    path: [{ id: 'home', name: '우리 집' }, { id: 'bedroom', name: '안방' }, { id: 'closet', name: '옷장' }],
  };
  jest.mocked(searchItems).mockResolvedValueOnce([result]);
  await renderRouter({ 'folder/[id]': FolderScreen }, { initialUrl: '/folder/bedroom' });

  const input = await screen.findByLabelText('안방에서 물건 찾기');
  await fireEvent.changeText(input, '시계');
  expect(await screen.findByRole('link', { name: /손목시계/ })).toBeOnTheScreen();
  expect(searchItems).toHaveBeenLastCalledWith('시계', 'bedroom');
  await fireEvent.press(screen.getByRole('button', { name: '검색어 지우기' }));
  expect(screen.queryByRole('link', { name: /손목시계/ })).toBeNull();
});

test('물어보기가 비활성화된 상태에서 이전 대화 화면 링크를 열면 홈으로 돌아간다', async () => {
  await renderRouter({ _layout: RootLayout, index: HomeScreen, ask: AskScreen, storage: StorageScreen }, { initialUrl: '/ask' });
  expect(await screen.findByRole('header', { name: '어디 뒀지?' })).toBeOnTheScreen();
  expect(screen).toHavePathname('/');
  expect(screen.queryByLabelText('질문 입력')).toBeNull();
  expect(screen.queryByRole('tab', { name: '물어보기' })).toBeNull();
});

test('물어보기를 활성화하면 홈에서 대화를 열고 물건 상세로 이동할 수 있다', async () => {
  features.ask = true;
  const item = {
    id: 'sticker', name: '스티커', photoPath: null, folderId: 'closet',
    path: [{ id: 'home', name: '우리 집' }, { id: 'closet', name: '옷장' }],
  };
  jest.mocked(searchItems).mockClear();
  jest.mocked(askForItems).mockClear();
  jest.mocked(askForItems).mockResolvedValueOnce([item]).mockResolvedValueOnce([]);
  jest.mocked(getItemDetails).mockResolvedValueOnce({ ...item, note: null });
  await renderRouter({
    _layout: RootLayout, index: HomeScreen, ask: AskScreen, storage: StorageScreen,
    'folder/[id]': FolderScreen, 'item/[id]': ItemScreen, 'item/new': NewItemScreen,
  });

  expect(screen.queryByLabelText('질문 입력')).toBeNull();
  expect(screen.getByRole('tab', { name: '홈', selected: true })).toBeOnTheScreen();
  expect(screen.queryByRole('tab', { name: '내 정보' })).toBeNull();
  await fireEvent.press(screen.getByRole('link', { name: /엄마에게 물어보기/ }));
  expect(screen).toHavePathname('/ask');
  expect(screen.getByRole('tab', { name: '물어보기', selected: true })).toBeOnTheScreen();
  const input = screen.getByLabelText('질문 입력');
  expect(screen.queryByLabelText(/에서 물건 찾기$/)).toBeNull();
  await fireEvent.changeText(input, '야 스티커 어딨냐');
  expect(askForItems).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: '물어보기' }));
  expect(await screen.findByText('스티커 찾았다! 옷장에 있어.')).toBeOnTheScreen();
  expect(screen.getByText('야 스티커 어딨냐')).toBeOnTheScreen();
  expect(screen.getByText('우리 집 › 옷장')).toBeOnTheScreen();
  expect(askForItems).toHaveBeenLastCalledWith('야 스티커 어딨냐');
  expect(searchItems).not.toHaveBeenCalled();

  await fireEvent.changeText(input, '아까 쓰던 그거 어딨냐');
  await fireEvent.press(screen.getByRole('button', { name: '물어보기' }));
  expect(await screen.findByText(/이름을 조금 다르게 말해 볼래/)).toBeOnTheScreen();
  expect(screen.getByText('뭐 찾고 있어?')).toBeOnTheScreen();
  expect(screen.getByText('아까 쓰던 그거 어딨냐')).toBeOnTheScreen();
  expect(screen.getByText('우리 집 › 옷장')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('link', { name: /스티커/ }));
  expect(screen).toHavePathname('/item/sticker');
  expect(await screen.findByRole('button', { name: '스티커 이름 변경' })).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: '물어보기', selected: true })).toBeOnTheScreen();
  expect(screen.getAllByRole('tab')).toHaveLength(3);
  await act(() => router.back());
  expect(screen.getByText('야 스티커 어딨냐')).toBeOnTheScreen();
  jest.mocked(listRootFolders).mockResolvedValue([{ id: 'home', name: '우리 집' }, { id: 'office', name: '회사' }]);
  await fireEvent.press(screen.getByRole('tab', { name: '보관함' }));
  expect(screen).toHavePathname('/storage');
  expect(screen).toHaveSearchParams({ tabSlide: 'right:1' });
  expect(screen.getByRole('tab', { name: '보관함', selected: true })).toBeOnTheScreen();
  await fireEvent.press(await screen.findByRole('button', { name: '우리 집 장소 바꾸기' }));
  expect(screen.getByRole('button', { name: '우리 집', selected: true })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '회사' }));
  await fireEvent.press(await screen.findByRole('button', { name: '회사 장소 바꾸기' }));
  expect(screen.getByRole('button', { name: '회사', selected: true })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '장소 목록 닫기' }));
  await fireEvent.press(screen.getByRole('tab', { name: '물어보기' }));
  expect(screen).toHavePathname('/ask');
  expect(screen).toHaveSearchParams({ tabSlide: 'left:2' });
  await fireEvent.press(screen.getByRole('tab', { name: '홈' }));
  expect(screen).toHavePathname('/');
  expect(screen).toHaveSearchParams({ tabSlide: 'left:3' });

  await fireEvent.press(screen.getByRole('tab', { name: '보관함' }));
  await fireEvent.press(screen.getByRole('tab', { name: '물어보기' }));
  await fireEvent.press(screen.getByRole('button', { name: '홈으로 돌아가기' }));
  expect(await screen.findByRole('tab', { name: '홈', selected: true })).toBeOnTheScreen();
  expect(screen).toHavePathname('/');
});

test('키보드가 열린 상태에서 하단 탭을 누르면 먼저 키보드를 닫는다', async () => {
  const visible = jest.spyOn(Keyboard, 'isVisible');
  const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
  try {
    await renderRouter({ _layout: RootLayout, index: HomeScreen, storage: StorageScreen, ask: AskScreen });
    visible.mockReturnValueOnce(true);
    await fireEvent.press(screen.getByRole('tab', { name: '보관함' }));
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(screen).toHavePathname('/');
    await fireEvent.press(screen.getByRole('tab', { name: '보관함' }));
    expect(screen).toHavePathname('/storage');
  } finally {
    visible.mockRestore();
    dismiss.mockRestore();
  }
});

test.each([
  { folderId: 'home', path: [{ id: 'home', name: '우리 집' }], route: '/storage', name: '우리 집' },
  { folderId: 'closet', path: [{ id: 'home', name: '우리 집' }, { id: 'closet', name: '옷장' }], route: '/folder/closet', name: '옷장' },
])('물건 상세에서 보관 위치를 바로 연다 ($name)', async ({ folderId, path, route, name }) => {
  jest.mocked(listRootFolders).mockResolvedValue([{ id: 'home', name: '우리 집' }]);
  jest.mocked(getItemDetails).mockResolvedValueOnce({
    id: 'watch', name: '시계', photoPath: null, note: null, folderId, path,
  });
  await renderRouter({
    storage: StorageScreen, 'folder/[id]': FolderScreen, 'item/[id]': ItemScreen,
  }, { initialUrl: '/item/watch' });

  await fireEvent.press(await screen.findByRole('link', { name: /위치 열기/ }));
  expect(screen).toHavePathname(route);
  if (folderId === 'home') {
    expect(await screen.findByRole('header', { name })).toBeOnTheScreen();
  } else {
    expect(await screen.findByRole('button', { name: name + ' 이름 변경' })).toBeOnTheScreen();
  }
});

test('보관 위치를 삭제한 뒤 돌아온 물건 상세에서 삭제된 물건을 표시하지 않는다', async () => {
  const item = {
    id: 'closet-watch', name: '손목시계', photoPath: null, note: null, folderId: 'closet',
    path: [{ id: 'home', name: '우리 집' }, { id: 'bedroom', name: '안방' }, { id: 'closet', name: '옷장' }],
  };
  const contents = { folderCount: 0, itemCount: 1 };
  jest.mocked(listRootFolders).mockResolvedValue([{ id: 'home', name: '우리 집' }]);
  jest.mocked(searchItems).mockResolvedValueOnce([item]);
  jest.mocked(getItemDetails).mockResolvedValueOnce(item).mockResolvedValueOnce(null);
  jest.mocked(deleteChildFolder).mockResolvedValueOnce({ status: 'confirm', contents }).mockResolvedValueOnce({ status: 'deleted' });
  await renderRouter({
    _layout: RootLayout, index: HomeScreen, storage: StorageScreen, ask: AskScreen,
    'folder/[id]': FolderScreen, 'item/[id]': ItemScreen, 'item/new': NewItemScreen,
  }, { initialUrl: '/storage' });

  await fireEvent.changeText(await screen.findByLabelText('우리 집에서 물건 찾기'), item.name);
  await fireEvent.press(await screen.findByRole('link', { name: /손목시계/ }));
  expect(screen).toHavePathname('/item/closet-watch');
  await fireEvent.press(await screen.findByRole('link', { name: /위치 열기/ }));
  expect(screen).toHavePathname('/folder/closet');
  await fireEvent.press(await screen.findByRole('button', { name: '위치 삭제' }));
  await fireEvent.press(screen.getByRole('button', { name: '위치 삭제 확인' }));
  await fireEvent.press(await screen.findByRole('button', { name: '모두 삭제' }));
  expect(deleteChildFolder).toHaveBeenLastCalledWith('closet', contents);
  expect(screen).toHavePathname('/folder/bedroom');

  await act(() => router.back());
  expect(screen).toHavePathname('/item/closet-watch');
  expect(await screen.findByText('물건을 찾을 수 없어요.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: '손목시계 이름 변경' })).toBeNull();
});

test('목록에서 물건 상세를 열어 사진과 전체 보관 위치를 확인한다', async () => {
  const item = { id: 'watch', name: '시계', photoPath: 'images/watch.jpg' };
  jest.mocked(listRootFolders).mockResolvedValue([{ id: 'home', name: '우리 집' }]);
  jest.mocked(listItems).mockResolvedValueOnce([item]);
  jest.mocked(getItemDetails).mockResolvedValueOnce({
    ...item,
    note: null,
    folderId: 'closet',
    path: [{ id: 'home', name: '우리 집' }, { id: 'bedroom', name: '안방' }, { id: 'closet', name: '옷장' }],
  });
  await renderRouter({ 'folder/[id]': FolderScreen, 'item/[id]': ItemScreen }, { initialUrl: '/folder/closet' });

  expect(await screen.findByRole('button', { name: '카드 보기', selected: true })).toBeOnTheScreen();
  expect(screen.getByText('시계')).toHaveProp('numberOfLines', 1);
  await fireEvent.press(screen.getByRole('button', { name: '목록 보기' }));
  expect(screen.getByRole('button', { name: '목록 보기', selected: true })).toBeOnTheScreen();
  expect(screen.getByText('시계')).toHaveProp('numberOfLines', 1);
  await fireEvent.press(screen.getByRole('button', { name: '카드 보기' }));
  expect(screen.getByRole('button', { name: '카드 보기', selected: true })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '목록 보기' }));
  await fireEvent.press(await screen.findByRole('link', { name: '시계' }));
  expect(screen).toHavePathname('/item/watch');
  expect(await screen.findByRole('button', { name: '시계 이름 변경' })).toBeOnTheScreen();
  expect(screen.getByText('우리 집 › 안방 › 옷장')).toBeOnTheScreen();
  expect(screen.getByLabelText('시계 사진')).toHaveProp('source', { uri: 'file:///documents/images/watch.jpg' });
  await fireEvent.press(screen.getByRole('button', { name: '사진 크게 보기' }));
  expect(screen.getByLabelText('확대 사진')).toHaveProp('source', { uri: 'file:///documents/images/watch.jpg' });
  await fireEvent.press(screen.getByRole('button', { name: '사진 크게 보기 닫기' }));
  expect(screen.queryByLabelText('확대 사진')).toBeNull();
  expect(screen).toHavePathname('/item/watch');
  await fireEvent.press(screen.getByRole('button', { name: '자주 찾는 물건으로 등록' }));
  expect(setItemFavorite).toHaveBeenLastCalledWith('watch', true);
  await fireEvent.press(await screen.findByRole('button', { name: '자주 찾는 물건에서 해제', selected: true }));
  expect(setItemFavorite).toHaveBeenLastCalledWith('watch', false);
  expect(await screen.findByRole('button', { name: '자주 찾는 물건으로 등록' })).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: '시계 이름 변경' }));
  await fireEvent.changeText(screen.getByLabelText('새 물건 이름'), ' 손목시계 ');
  await fireEvent.press(screen.getByRole('button', { name: '이름 저장' }));
  expect(renameItem).toHaveBeenCalledWith('watch', '손목시계');
  expect(await screen.findByRole('button', { name: '손목시계 이름 변경' })).toBeOnTheScreen();
  expect(screen.getByLabelText('손목시계 사진')).toHaveProp('source', { uri: 'file:///documents/images/watch.jpg' });

  jest.mocked(listItems).mockResolvedValueOnce([{ ...item, name: '손목시계' }]);
  await act(() => router.back());
  expect(await screen.findByRole('link', { name: '손목시계' })).toBeOnTheScreen();
});

test('여러 물건을 같은 위치에 연달아 저장하고 실패한 입력은 유지한다', async () => {
  const watch = { id: 'watch', name: '시계', photoPath: null };
  const passport = { id: 'passport', name: '여권', photoPath: null };
  const watchPhoto = { uri: 'file:///cache/watch.jpg', width: 100, height: 100 };
  const extraPhoto = { uri: 'file:///cache/watch-back.jpg', width: 100, height: 100 };
  jest.mocked(listRootFolders).mockResolvedValue([{ id: 'home', name: '우리 집' }]);
  jest.mocked(createItems).mockRejectedValueOnce(new Error('save failed')).mockResolvedValueOnce(undefined);
  jest.mocked(launchImageLibraryAsync)
    .mockResolvedValueOnce({ canceled: false, assets: [watchPhoto] })
    .mockResolvedValueOnce({ canceled: false, assets: [extraPhoto] });
  await renderRouter({ storage: StorageScreen, 'item/new': NewItemScreen }, { initialUrl: '/storage' });

  await fireEvent.press(await screen.findByRole('button', { name: '물건 추가' }));
  const entry = await screen.findByLabelText('물건 이름');
  expect(screen.queryByRole('button', { name: '앨범에서 사진 추가' })).toBeNull();
  await fireEvent.changeText(entry, '손목시계');
  await fireEvent(entry, 'submitEditing');
  expect(entry).toHaveProp('value', '');
  await fireEvent.press(screen.getByRole('button', { name: '손목시계' }));
  await fireEvent.changeText(screen.getByLabelText('담은 물건 이름'), watch.name);
  await fireEvent.press(screen.getByRole('button', { name: '앨범에서 사진 추가' }));
  await fireEvent.press(screen.getByRole('button', { name: '＋ 사진 추가' }));
  await fireEvent.press(screen.getByRole('button', { name: '앨범에서 사진 추가' }));
  await fireEvent.press(screen.getByRole('button', { name: watch.name }));
  expect(screen.getByText('사진 2장')).toBeOnTheScreen();
  await fireEvent.changeText(entry, passport.name);
  expect(screen.queryByRole('button', { name: '물건 2개 저장' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: '목록에 물건 추가' }));
  await fireEvent.changeText(entry, '우산');
  expect(createItems).not.toHaveBeenCalled();
  const save = () => fireEvent.press(screen.getByRole('button', { name: '물건 2개 저장' }));
  await save();
  expect(screen.getByRole('alert')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: watch.name })).toBeOnTheScreen();
  expect(entry).toHaveProp('value', '우산');

  jest.mocked(listItems).mockResolvedValueOnce([watch, passport]);
  await save();
  expect(createItems).toHaveBeenLastCalledWith('home', [
    { name: watch.name, note: '', photo: watchPhoto, extraPhotos: [extraPhoto] },
    { name: passport.name, note: '' },
  ]);
  expect(screen).toHavePathname('/storage');
  expect(await screen.findByRole('link', { name: '여권' })).toBeOnTheScreen();
});

test('카드는 물건 수만큼 표시하고 목록은 이름 왼쪽에 사진을 표시한다', async () => {
  jest.mocked(listRootFolders).mockResolvedValue([{ id: 'home', name: '우리 집' }]);
  jest.mocked(listItems).mockResolvedValueOnce([
    { id: 'watch', name: '시계', photoPath: 'images/watch.jpg' },
    { id: 'passport', name: '여권', photoPath: null },
  ]);
  await renderRouter({ storage: StorageScreen }, { initialUrl: '/storage' });

  const rows = await screen.findAllByTestId('item-card-row');
  expect(rows).toHaveLength(1);
  expect(within(rows[0]).getByRole('link', { name: '시계' })).toBeOnTheScreen();
  expect(within(rows[0]).getByRole('link', { name: '여권' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '목록 보기' }));
  const name = screen.getByText('시계');
  const photo = screen.getByLabelText('시계 사진');
  expect(name.parent).toBe(photo.parent);
  expect(photo.parent?.children.indexOf(photo)).toBeLessThan(photo.parent?.children.indexOf(name) ?? -1);
});

test('카드와 목록을 각각 화면 높이에 맞춰 옆으로 넘길 수 있다', async () => {
  jest.mocked(listRootFolders).mockResolvedValue([{ id: 'home', name: '우리 집' }]);
  jest.mocked(listItems).mockResolvedValueOnce(Array.from({ length: 7 }, (_, index) => ({
    id: `item-${index}`, name: `물건 ${index + 1}`, photoPath: null,
  })));
  await renderRouter({ storage: StorageScreen }, { initialUrl: '/storage' });

  expect(await screen.findByTestId('item-card-scroll-indicator', { includeHiddenElements: true })).toBeOnTheScreen();
  expect(screen.getByRole('link', { name: '물건 5' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '목록 보기' }));
  await fireEvent(screen.getByTestId('item-collection'), 'layout', { nativeEvent: { layout: { width: 320 } } });
  const pages = screen.getAllByTestId('item-collection-page');
  expect(pages.map((page) => within(page).getAllByRole('link').length)).toEqual([6, 1]);
  expect(screen.getByTestId('item-card-scroll-indicator', { includeHiddenElements: true })).toBeOnTheScreen();
  expect(screen.getAllByRole('link', { name: /^물건 \d/ })).toHaveLength(7);
  expect(screen.getAllByRole('link', { name: /^물건 \d/ })[0]).toHaveProp('accessibilityLabel', '물건 7');
  await fireEvent.press(screen.getByRole('button', { name: '물건 정렬, 최근 등록순' }));
  expect(screen.getByRole('button', { name: '최근 등록순', selected: true })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '이름순' }));
  expect(screen.getAllByRole('link', { name: /^물건 \d/ })[0]).toHaveProp('accessibilityLabel', '물건 1');
});

test('선택한 보관 장소는 내용 삭제를 확인한 뒤 삭제하고 홈으로 돌아간다', async () => {
  const home = { id: 'home', name: '우리 집' };
  const office = { id: 'office', name: '회사' };
  const contents = { folderCount: 1, itemCount: 2 };
  jest.mocked(listRootFolders).mockResolvedValue([home, office]);
  jest.mocked(deleteRootFolder)
    .mockResolvedValueOnce({ status: 'confirm', contents })
    .mockResolvedValueOnce({ status: 'deleted' });
  await renderRouter({ _layout: RootLayout, index: HomeScreen, storage: StorageScreen }, {
    initialUrl: '/storage?locationId=office',
  });

  await fireEvent.press(await screen.findByRole('button', { name: '장소 삭제' }));
  expect(screen.getByRole('header', { name: '회사 장소를 삭제할까요?' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '장소 삭제 확인' }));
  expect(deleteRootFolder).toHaveBeenCalledTimes(1);
  expect(deleteRootFolder).toHaveBeenLastCalledWith('office');
  expect(await screen.findByText(/하위 위치 1곳, 물건 2개/)).toBeOnTheScreen();

  jest.mocked(listRootFolders).mockResolvedValue([home]);
  await fireEvent.press(screen.getByRole('button', { name: '모두 삭제' }));
  expect(deleteRootFolder).toHaveBeenLastCalledWith('office', contents);
  expect(screen).toHavePathname('/');
  expect(await screen.findByRole('link', { name: '우리 집' })).toBeOnTheScreen();
  expect(screen.queryByRole('link', { name: '회사' })).toBeNull();
});

test('내용이 남은 위치는 취소할 수 있고 두 번째 확인 뒤 함께 삭제된다', async () => {
  jest.mocked(deleteChildFolder).mockClear();
  jest.mocked(listRootFolders).mockResolvedValue([{ id: 'home', name: '우리 집' }]);
  const contents = { folderCount: 2, itemCount: 5 };
  jest.mocked(deleteChildFolder)
    .mockResolvedValueOnce({ status: 'confirm', contents })
    .mockResolvedValueOnce({ status: 'confirm', contents })
    .mockResolvedValueOnce({ status: 'deleted' });
  await renderRouter({
    _layout: RootLayout, index: HomeScreen, storage: StorageScreen, ask: AskScreen,
    'folder/[id]': FolderScreen, 'item/[id]': ItemScreen, 'item/new': NewItemScreen,
  }, { initialUrl: '/storage' });

  await fireEvent.press(await screen.findByRole('tab', { name: '안쪽 공간 1' }));
  await fireEvent.press(await screen.findByRole('link', { name: '안방' }));
  await fireEvent.press(await screen.findByRole('button', { name: '위치 삭제' }));
  expect(screen.getByRole('header', { name: '안방 위치를 삭제할까요?' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '위치 삭제 확인' }));
  expect(await screen.findByText(/하위 위치 2곳, 물건 5개 및 관련 사진이 함께 삭제돼요/)).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: '안방 안의 내용까지 삭제할까요?' })).toBeOnTheScreen();
  expect(screen).toHavePathname('/folder/bedroom');
  expect(screen.queryByRole('button', { name: '위치 삭제 확인' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: '취소' }));
  expect(screen.queryByRole('button', { name: '모두 삭제' })).toBeNull();
  expect(deleteChildFolder).toHaveBeenCalledTimes(1);

  jest.mocked(listChildFolders).mockResolvedValueOnce([]);
  await fireEvent.press(screen.getByRole('button', { name: '위치 삭제' }));
  await fireEvent.press(screen.getByRole('button', { name: '위치 삭제 확인' }));
  expect(deleteChildFolder).toHaveBeenLastCalledWith('bedroom');
  await fireEvent.press(await screen.findByRole('button', { name: '모두 삭제' }));
  expect(deleteChildFolder).toHaveBeenLastCalledWith('bedroom', contents);
  expect(screen).toHavePathname('/storage');
  await fireEvent.press(await screen.findByRole('tab', { name: '안쪽 공간 0' }));
  expect(await screen.findByText('아직 이곳에 등록된 보관 장소가 없어요.')).toBeOnTheScreen();
  expect(screen.queryByRole('link', { name: '안방' })).toBeNull();
});

test('홈에서 최근 물건이 장소별로 보이고 상세에서 돌아오면 갱신된다', async () => {
  const home = { id: 'home', name: '우리 집' };
  const item = { id: 'watch', name: '시계', photoPath: 'images/watch.jpg', locationId: 'home', itemCount: 2 };
  const pen = { id: 'pen', name: '볼펜', photoPath: null, locationId: 'office', itemCount: 1 };
  jest.mocked(listRootFolders).mockResolvedValue([home, { id: 'office', name: '회사' }, { id: 'warehouse', name: '창고' }]);
  jest.mocked(listRootChildFolders).mockResolvedValueOnce([
    { id: 'room', name: '내방', locationId: 'home' },
    { id: 'bedroom', name: '안방', locationId: 'home' },
    { id: 'living', name: '거실', locationId: 'home' },
  ]);
  jest.mocked(listRecentItemsByLocation)
    .mockResolvedValueOnce([item, pen])
    .mockResolvedValueOnce([
      { id: 'passport', name: '여권', photoPath: null, locationId: 'home', itemCount: 2 },
      { ...item, itemCount: 2 },
      pen,
    ]);
  jest.mocked(getItemDetails).mockResolvedValueOnce({ ...item, folderId: home.id, path: [home], note: null });
  await renderRouter({ index: HomeScreen, storage: StorageScreen, 'item/[id]': ItemScreen, 'item/new': NewItemScreen });

  const [homeRow, officeRow, emptyRow] = await screen.findAllByTestId('home-place-row');
  const watch = await within(homeRow).findByRole('link', { name: '시계' });
  expect(within(homeRow).getByText('물건 2개')).toBeOnTheScreen();
  expect(within(homeRow).getByLabelText('보관 공간 내방 · 안방 외 1곳')).toBeOnTheScreen();
  expect(within(homeRow).getAllByText('+1')).toHaveLength(2);
  expect(within(officeRow).getByRole('link', { name: '볼펜' })).toBeOnTheScreen();
  expect(within(officeRow).queryByRole('link', { name: '시계' })).toBeNull();
  expect(within(emptyRow).getByText('아직 물건이 없어요.')).toBeOnTheScreen();
  expect(within(emptyRow).getByRole('link', { name: '창고에 물건 추가' })).toBeOnTheScreen();
  await fireEvent.press(watch);
  expect(screen).toHavePathname('/item/watch');
  expect(await screen.findByLabelText('시계 사진')).toBeOnTheScreen();
  await act(() => router.back());
  expect(await screen.findByRole('link', { name: '여권' })).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('link', { name: '창고에 물건 추가' }));
  expect(screen).toHavePathname('/item/new');
  expect(await screen.findByText('창고')).toBeOnTheScreen();
  expect(await screen.findByLabelText('물건 이름')).toBeOnTheScreen();
  await act(() => router.back());
  expect(screen).toHavePathname('/');
});

test('물건 상세에서 메모를 추가하고 편집하거나 비울 수 있다', async () => {
  jest.mocked(getItemDetails).mockResolvedValueOnce({
    id: 'passport', name: '여권', folderId: 'home', photoPath: null, path: [], note: null,
  });
  jest.mocked(saveItemNote)
    .mockResolvedValueOnce('검은 파우치 안')
    .mockResolvedValueOnce('파우치 앞주머니')
    .mockResolvedValueOnce(null);
  await renderRouter({ 'item/[id]': ItemScreen }, { initialUrl: '/item/passport' });

  await fireEvent.press(await screen.findByRole('button', { name: /메모 추가/ }));
  await fireEvent.changeText(screen.getByLabelText('메모 내용'), '검은 파우치 안');
  await fireEvent.press(screen.getByRole('button', { name: '메모 저장' }));
  expect(saveItemNote).toHaveBeenLastCalledWith('passport', '검은 파우치 안');
  expect(await screen.findByText('검은 파우치 안')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: '메모 수정' }));
  expect(screen.getByLabelText('메모 내용')).toHaveProp('value', '검은 파우치 안');
  await fireEvent.changeText(screen.getByLabelText('메모 내용'), '파우치 앞주머니');
  await fireEvent.press(screen.getByRole('button', { name: '메모 저장' }));
  expect(await screen.findByText('파우치 앞주머니')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: '메모 수정' }));
  await fireEvent.changeText(screen.getByLabelText('메모 내용'), '');
  await fireEvent.press(screen.getByRole('button', { name: '메모 저장' }));
  expect(saveItemNote).toHaveBeenLastCalledWith('passport', '');
  expect(await screen.findByRole('button', { name: /메모 추가/ })).toBeOnTheScreen();
  expect(screen.queryByText('파우치 앞주머니')).toBeNull();
});

test('홈의 장소를 누르면 해당 장소가 선택된 보관함을 연다', async () => {
  const home = { id: 'home', name: '우리 집' };
  const office = { id: 'office', name: '회사' };
  jest.mocked(listRootFolders).mockResolvedValue([home, office]);
  await renderRouter({ index: HomeScreen, storage: StorageScreen });

  expect(await screen.findByRole('link', { name: '우리 집' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('link', { name: '회사' }));
  expect(screen).toHavePathname('/storage');
  expect(await screen.findByRole('button', { name: '회사 장소 바꾸기' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: '장소 추가' })).toBeNull();
  expect(screen.queryByRole('button', { name: '회사 이름 변경' })).toBeNull();
  expect(screen.queryByRole('link', { name: '안방' })).toBeNull();

  jest.mocked(listRootFolders).mockResolvedValue([home, office, { id: 'warehouse', name: '창고' }]);
  await act(() => router.back());
  expect(await screen.findByRole('link', { name: '창고' })).toBeOnTheScreen();
});

test('홈에서 장소를 추가하고 새 카드로 해당 보관함을 연다', async () => {
  const home = { id: 'home', name: '우리 집' };
  const office = { id: 'office', name: '회사', coverPath: 'icon:office' };
  jest.mocked(listRootFolders).mockResolvedValue([home]);
  jest.mocked(createRootFolder).mockResolvedValueOnce(office);
  await renderRouter({ index: HomeScreen, storage: StorageScreen, 'place/new': NewPlaceScreen });

  await fireEvent.press(await screen.findByRole('button', { name: '장소 추가' }));
  expect(screen).toHavePathname('/place/new');
  expect(screen.getByRole('button', { name: '장소 저장' })).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('장소 이름'), ' 회사 ');
  expect(screen.getByRole('button', { name: '장소 저장' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: '회사 아이콘' }));
  expect(screen.getByRole('button', { name: '장소 저장' })).toBeEnabled();
  expect(screen.queryByRole('button', { name: '이미지 제거' })).toBeNull();
  jest.mocked(listRootFolders).mockResolvedValue([home, office]);
  await fireEvent.press(screen.getByRole('button', { name: '장소 저장' }));
  expect(createRootFolder).toHaveBeenCalledWith('회사', { icon: 'office' });
  expect(screen).toHavePathname('/');
  const card = await screen.findByRole('link', { name: '회사' });
  await fireEvent.press(card);
  expect(await screen.findByRole('button', { name: '회사 장소 바꾸기' })).toBeOnTheScreen();
});

test('장소 추가에서 기본 아이콘을 고르고 카메라 사진으로 바꿔 저장한다', async () => {
  const asset = { uri: 'file:///cache/office.jpg', width: 100, height: 100 };
  jest.mocked(listRootFolders).mockResolvedValue([{ id: 'home', name: '우리 집', coverPath: null }]);
  jest.mocked(requestCameraPermissionsAsync).mockResolvedValueOnce({
    granted: true, status: PermissionStatus.GRANTED, canAskAgain: true, expires: 'never',
  });
  jest.mocked(launchCameraAsync).mockResolvedValueOnce({ canceled: false, assets: [asset] });
  jest.mocked(createRootFolder).mockResolvedValueOnce({ id: 'office', name: '회사', coverPath: 'place-covers/office.jpg' });
  await renderRouter({ index: HomeScreen, 'place/new': NewPlaceScreen });

  await fireEvent.press(await screen.findByRole('button', { name: '보관 장소 목록에서 장소 추가' }));
  await fireEvent.press(screen.getByRole('button', { name: '회사 아이콘' }));
  expect(screen.getByRole('button', { name: '회사 아이콘', selected: true })).toBeOnTheScreen();
  expect(screen.getByLabelText('장소 이름')).toHaveProp('value', '회사');
  await fireEvent.press(screen.getByRole('button', { name: '작업실 아이콘' }));
  expect(screen.getByLabelText('장소 이름')).toHaveProp('value', '작업실');
  await fireEvent.changeText(screen.getByLabelText('장소 이름'), '본사');
  await fireEvent.press(screen.getByRole('button', { name: '회사 아이콘' }));
  expect(screen.getByLabelText('장소 이름')).toHaveProp('value', '본사');
  await fireEvent.changeText(screen.getByLabelText('장소 이름'), '회사');
  expect(screen.queryByRole('button', { name: '사진 찍기' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: '사진을 대표 이미지로 사용' }));
  await fireEvent.press(screen.getByRole('button', { name: '사진 찍기' }));
  expect(await screen.findByLabelText('선택한 장소 사진')).toHaveProp('source', { uri: asset.uri });
  jest.mocked(listRootFolders).mockResolvedValue([
    { id: 'home', name: '우리 집', coverPath: null },
    { id: 'office', name: '회사', coverPath: 'place-covers/office.jpg' },
  ]);
  await fireEvent.press(screen.getByRole('button', { name: '장소 저장' }));
  expect(createRootFolder).toHaveBeenLastCalledWith('회사', { photo: asset });
  expect(await screen.findByRole('link', { name: '회사' })).toBeOnTheScreen();
});

test('홈에서 장소의 대표 아이콘과 사진을 바꿀 수 있다', async () => {
  const asset = { uri: 'file:///cache/office.jpg', width: 100, height: 100 };
  jest.mocked(listRootFolders).mockResolvedValue([{ id: 'office', name: '회사', coverPath: 'preset:office' }]);
  jest.mocked(requestCameraPermissionsAsync).mockResolvedValueOnce({
    granted: true, status: PermissionStatus.GRANTED, canAskAgain: true, expires: 'never',
  });
  jest.mocked(launchCameraAsync).mockResolvedValueOnce({ canceled: false, assets: [asset] });
  jest.mocked(updateFolderCover).mockResolvedValueOnce('icon:warehouse').mockResolvedValueOnce('place-covers/office.jpg');
  await renderRouter({ index: HomeScreen });

  const openCover = () => fireEvent.press(screen.getByRole('button', { name: '회사 대표 이미지 변경' }));
  await openCover();
  expect(screen.getByRole('button', { name: '회사', selected: true })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '창고' }));
  await fireEvent.press(screen.getByRole('button', { name: '대표 이미지 저장' }));
  expect(updateFolderCover).toHaveBeenLastCalledWith('office', { icon: 'warehouse' }, 'root');

  await openCover();
  expect(screen.getByRole('button', { name: '창고', selected: true })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '사진을 대표 이미지로 사용' }));
  await fireEvent.press(screen.getByRole('button', { name: '사진 찍기' }));
  expect(await screen.findByLabelText('선택한 사진')).toHaveProp('source', { uri: asset.uri });
  await fireEvent.press(screen.getByRole('button', { name: '대표 이미지 저장' }));
  expect(updateFolderCover).toHaveBeenLastCalledWith('office', { photo: asset }, 'root');
  await openCover();
  expect(screen.getByLabelText('선택한 사진')).toHaveProp('source', { uri: 'file:///documents/place-covers/office.jpg' });
});

test('홈의 장소 행에서 기존 이름을 바로 편집한다', async () => {
  jest.mocked(listRootFolders).mockResolvedValue([{ id: 'home', name: '우리 집' }, { id: 'office', name: '회사' }]);
  jest.mocked(listRecentItemsByLocation).mockResolvedValueOnce([
    { id: 'watch', name: '시계', photoPath: null, locationId: 'home', itemCount: 1 },
  ]);
  jest.mocked(renameFolder).mockResolvedValueOnce(undefined);
  await renderRouter({ index: HomeScreen });

  await fireEvent.press(await screen.findByRole('button', { name: '우리 집 이름 변경' }));
  expect(screen.getByLabelText('새 장소 이름')).toHaveProp('value', '우리 집');
  expect(screen.getByText('물건 1개')).toBeOnTheScreen();
  expect(screen.getByRole('link', { name: '시계' })).toBeOnTheScreen();
  expect(screen.queryByRole('link', { name: '우리 집' })).toBeNull();
  expect(screen.getByRole('link', { name: '회사' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '취소' }));
  expect(screen.getByRole('link', { name: '우리 집' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '우리 집 이름 변경' }));
  await fireEvent.changeText(screen.getByLabelText('새 장소 이름'), '본가');
  await fireEvent.press(screen.getByRole('button', { name: '이름 저장' }));
  expect(renameFolder).toHaveBeenCalledWith('home', '본가');
  expect(await screen.findByRole('link', { name: '본가' })).toBeOnTheScreen();
});
