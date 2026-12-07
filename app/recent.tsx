import { useAppLanguage } from "../src/AppLanguage";
import { listRecentItems } from '../src/db/items';
import HomeItemList from '../src/HomeItemList';

export default function RecentScreen() {
  const { t } = useAppLanguage();
  return <HomeItemList title={t("recent_items")} loadItems={listRecentItems} emptyTitle={t("you_havent_added_any_items_yet")} />;
}
