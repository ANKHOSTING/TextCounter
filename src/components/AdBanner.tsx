import React, { useContext, useState } from 'react';
import { View } from 'react-native';
import { BannerAd, BannerAdSize } from 'react-native-google-mobile-ads';
import { ADS_ENABLED, AdsReadyContext, BANNER_UNIT_ID } from '@/lib/ads';
import { usePro } from '@/lib/pro';

/** Banner ad for free users only. Hidden for TextCraft Pro subscribers. */
export function AdBanner() {
  const { pro } = usePro();
  const adsReady = useContext(AdsReadyContext);
  // Only reserve layout space once an ad has actually loaded.
  const [loaded, setLoaded] = useState(false);
  if (!ADS_ENABLED || !BANNER_UNIT_ID || pro || !adsReady) return null;
  return (
    // Until the first successful load the banner is taken out of flow (absolute, out of layout) so the
    // ScrollView above reaches the tab bar, while the native ad view keeps its size and can still load.
    <View
      pointerEvents={loaded ? 'auto' : 'none'}
      accessibilityElementsHidden={!loaded}
      importantForAccessibility={loaded ? 'auto' : 'no-hide-descendants'}
      style={loaded
        ? { alignItems: 'center' }
        : { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' }}
    >
      <BannerAd unitId={BANNER_UNIT_ID} size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        requestOptions={{ requestNonPersonalizedAdsOnly: true }}
        // Sticky on purpose: once an ad has loaded, never collapse. A failed auto-refresh still fires
        // onAdFailedToLoad while Android keeps showing the last ad, which must keep its layout space.
        onAdLoaded={(d) => { if (d && d.height > 0) setLoaded(true); }} />
    </View>
  );
}
