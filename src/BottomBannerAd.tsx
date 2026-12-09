import Constants, { ExecutionEnvironment } from 'expo-constants';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

const iosBannerId = 'ca-app-pub-2528436110422130/7527555970';

export default function BottomBannerAd({ visible }: { visible: boolean }) {
  if (Platform.OS !== 'ios' || Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    return null;
  }

  return <IOSBannerAd visible={visible} />;
}

function IOSBannerAd({ visible }: { visible: boolean }) {
  const [sdk, setSdk] = useState<typeof import('react-native-google-mobile-ads')>();

  useEffect(() => {
    let active = true;

    async function prepareBanner() {
      const ads = await import('react-native-google-mobile-ads');
      if (!__DEV__) {
        const consent = await ads.AdsConsent.gatherConsent();
        if (!consent.canRequestAds) return;
      }
      await ads.default().initialize();
      if (active) setSdk(ads);
    }

    void prepareBanner().catch(() => {
      // Ads are optional when the native SDK or consent service is unavailable.
    });
    return () => { active = false; };
  }, []);

  if (!visible || !sdk) return null;

  return (
    <View style={styles.banner}>
      <sdk.BannerAd
        unitId={__DEV__ ? sdk.TestIds.BANNER : iosBannerId}
        size={sdk.BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        requestOptions={{ requestNonPersonalizedAdsOnly: true }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { alignItems: 'center', marginTop: 8 },
});
