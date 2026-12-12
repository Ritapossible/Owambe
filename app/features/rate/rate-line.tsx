import { Linking, Pressable, Text, View } from 'react-native'
import { formatNaira } from '@owambe/core'
import { describeNairaMove } from './rate'
import { useRate } from './use-rate'
import { colors, space, theme } from '@/constants/app-styles'

/** The rate with CoinGecko's attribution, shown wherever a naira price appears. */
export function RateLine() {
  const rate = useRate()
  const live = !!rate.data && !rate.data.stale
  const value = rate.data
    ? `1 USDC = ${formatNaira(rate.data.ngnPerUsdc)}${rate.data.stale ? ' (last known)' : ''}`
    : rate.isError
      ? 'Naira rate unavailable'
      : 'Getting the naira rate…'
  const move = rate.data && !rate.data.stale ? describeNairaMove(rate.data.ngnChange24hPct) : undefined
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => void Linking.openURL('https://www.coingecko.com')}
      style={{ alignItems: 'center', flexDirection: 'row', gap: space.sm }}
    >
      <View
        style={{
          backgroundColor: live ? colors.green : rate.isError ? colors.danger : colors.muted,
          borderRadius: 4,
          height: 8,
          width: 8,
        }}
      />
      <Text style={[theme.muted, { flex: 1 }]}>
        {value}
        {move ? ` · ${move}` : ''} · Price data by <Text style={theme.link}>CoinGecko</Text>
      </Text>
    </Pressable>
  )
}
