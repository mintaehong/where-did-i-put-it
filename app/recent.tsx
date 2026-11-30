import { listRecentItems } from '../src/db/items';
import HomeItemList from '../src/HomeItemList';

export default function RecentScreen() {
  return <HomeItemList title="최근 물건" loadItems={listRecentItems} emptyTitle="아직 추가한 물건이 없어요." />;
}
