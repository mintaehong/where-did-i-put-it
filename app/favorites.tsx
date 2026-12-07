import { useAppLanguage } from "../src/AppLanguage";
import { listFavoriteItems } from '../src/db/items';
import HomeItemList from '../src/HomeItemList';

export default function FavoritesScreen() {
  const { t } = useAppLanguage();
  return (
    <HomeItemList
      title={t("favorites")}
      loadItems={listFavoriteItems}
      emptyTitle={t("you_havent_added_any_favorites_yet")}
      emptyHint={t("tap_the_star_on_an_item_to")}
    />
  );
}
