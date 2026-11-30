import { listFavoriteItems } from '../src/db/items';
import HomeItemList from '../src/HomeItemList';

export default function FavoritesScreen() {
  return (
    <HomeItemList
      title="자주 찾는 물건"
      loadItems={listFavoriteItems}
      emptyTitle="아직 자주 찾는 물건이 없어요."
      emptyHint="물건 상세에서 별표를 누르면 여기에 모여요."
    />
  );
}
