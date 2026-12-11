import { Linking, Pressable, Text } from 'react-native'
import { formatNaira } from '@owambe/core'
import { useRate } from './use-rate'
import { theme } from '@/constants/app-styles'

/** The rate with CoinGecko's attribution, shown wherever a naira price appears. */
export function RateLine() {
  const rate = useRate()
  const value = rate.data
    ? `1 USDC = ${formatNaira(rate.data.ngnPerUsdc)}${rate.data.stale ? ' (last known)' : ''}`
    : rate.isError
      ? 'Naira rate unavailable'
      : 'Getting the naira rate…'
  return (
    <Pressable accessibilityRole="link" onPress={() => void Linking.openURL('https://www.coingecko.com')}>
      <Text style={theme.muted}>
        {value} · Price data by <Text style={theme.link}>CoinGecko</Text>
      </Text>
    </Pressable>
  )
}
