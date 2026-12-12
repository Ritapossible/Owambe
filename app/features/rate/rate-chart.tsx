import { Text, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { formatNaira } from '@owambe/core'
import { colors, space, theme } from '@/constants/app-styles'
import { History } from './rate'

/** An SVG path through the points, scaled to fit a width × height box (top is the highest price). */
export function sparkPath(points: [number, number][], width: number, height: number, pad = 2): string {
  if (points.length < 2) return ''
  const t0 = points[0]![0]
  const t1 = points[points.length - 1]![0]
  const values = points.map(([, v]) => v)
  const low = Math.min(...values)
  const high = Math.max(...values)
  const x = (t: number) => (t1 === t0 ? 0 : ((t - t0) / (t1 - t0)) * width)
  const y = (v: number) => (high === low ? height / 2 : pad + (1 - (v - low) / (high - low)) * (height - pad * 2))
  return points.map(([t, v], i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
}

/** The naira price of USDC over the last 24 hours, from CoinGecko's market chart. */
export function RateChart({
  history,
  width = 300,
  height = 56,
}: {
  history: History
  width?: number
  height?: number
}) {
  const weaker = history.changePct > 0
  return (
    <View
      accessibilityLabel={`Naira price of USDC over 24 hours: from ${formatNaira(history.low)} to ${formatNaira(history.high)}`}
      style={{ gap: space.xs }}
      testID="rate-chart"
    >
      <Svg height={height} preserveAspectRatio="none" viewBox={`0 0 ${width} ${height}`} width="100%">
        <Path
          d={sparkPath(history.points, width, height)}
          fill="none"
          stroke={weaker ? colors.gold : colors.green}
          strokeLinejoin="round"
          strokeWidth={2}
        />
      </Svg>
      <View style={theme.row}>
        <Text style={theme.muted}>24h low {formatNaira(history.low)}</Text>
        <Text style={theme.muted}>high {formatNaira(history.high)}</Text>
      </View>
    </View>
  )
}
