import { ReactNode } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleProp, Text, View, ViewStyle } from 'react-native'
import { Edge, SafeAreaView } from 'react-native-safe-area-context'
import Svg, { Circle, G, Path, Rect } from 'react-native-svg'
import { colors, fonts, radius, space, theme } from '@/constants/app-styles'
import { formatError } from '@/utils/format-error'

/* Layout ------------------------------------------------------------------------------------ */

/**
 * A screen on the party-night background. Scrolls by default; `footer` stays pinned at the bottom
 * for the main action. Screens under the stack header only need the bottom safe area.
 */
export function Screen({
  children,
  footer,
  scroll = true,
  edges = ['bottom', 'left', 'right'],
  overlay,
}: {
  children: ReactNode
  footer?: ReactNode
  scroll?: boolean
  edges?: Edge[]
  /** Drawn over everything, e.g. the falling notes. */
  overlay?: ReactNode
}) {
  return (
    <SafeAreaView edges={edges} style={theme.screen}>
      {scroll ? (
        <ScrollView contentContainerStyle={theme.scroll} keyboardShouldPersistTaps="handled" style={theme.screen}>
          {children}
        </ScrollView>
      ) : (
        <View style={[theme.screen, theme.scroll]}>{children}</View>
      )}
      {footer ? <View style={footerStyle}>{footer}</View> : null}
      {overlay}
    </SafeAreaView>
  )
}

const footerStyle: ViewStyle = {
  backgroundColor: colors.night,
  borderTopColor: colors.line,
  borderTopWidth: 1,
  gap: space.sm,
  paddingHorizontal: space.xl,
  paddingVertical: space.md,
}

/** Small uppercase label above a title or a value, in the landing page's mono style. */
export function Eyebrow({ children, color }: { children: ReactNode; color?: string }) {
  return <Text style={[theme.eyebrow, color ? { color } : null]}>{children}</Text>
}

/** Eyebrow, title and an optional line of body text: the top of most screens. */
export function ScreenTitle({ eyebrow, title, body }: { eyebrow?: string; title: string; body?: ReactNode }) {
  return (
    <View style={{ gap: space.sm }}>
      {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
      <Text accessibilityRole="header" style={theme.title}>
        {title}
      </Text>
      {body ? <Text style={theme.body}>{body}</Text> : null}
    </View>
  )
}

export function Card({
  children,
  paper,
  style,
  testID,
}: {
  children: ReactNode
  paper?: boolean
  style?: StyleProp<ViewStyle>
  testID?: string
}) {
  return (
    <View style={[paper ? theme.paperCard : theme.card, style]} testID={testID}>
      {children}
    </View>
  )
}

export function Divider() {
  return <View style={theme.divider} />
}

/** A labelled number, e.g. "Sprayed ₦12,000". */
export function Stat({
  label,
  value,
  size = 'lg',
  align = 'left',
  testID,
  color,
}: {
  label: string
  value: string
  size?: 'xl' | 'lg' | 'md'
  align?: 'left' | 'right' | 'center'
  testID?: string
  color?: string
}) {
  const fontSize = size === 'xl' ? 52 : size === 'lg' ? 36 : 26
  return (
    <View style={{ alignItems: align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center', gap: 2 }}>
      <Eyebrow color={colors.muted}>{label}</Eyebrow>
      <Text
        adjustsFontSizeToFit
        numberOfLines={1}
        style={[theme.bigNumber, { fontSize, lineHeight: Math.round(fontSize * 1.12) }, color ? { color } : null]}
        testID={testID}
      >
        {value}
      </Text>
    </View>
  )
}

/* Controls ---------------------------------------------------------------------------------- */

export function Button({
  title,
  onPress,
  disabled,
  busy,
  kind = 'primary',
  icon,
  testID,
}: {
  title: string
  onPress: () => void
  disabled?: boolean
  busy?: boolean
  /** gold: the one main action on a screen. primary: cream. quiet: outlined. */
  kind?: 'primary' | 'gold' | 'quiet'
  icon?: IconName
  testID?: string
}) {
  const off = disabled || busy
  const textColor = kind === 'quiet' ? colors.text : colors.ink
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        theme.button,
        kind === 'gold' && theme.buttonGold,
        kind === 'quiet' && theme.buttonQuiet,
        pressed && !off && theme.buttonPressed,
        off && theme.buttonDisabled,
      ]}
      testID={testID}
    >
      {busy ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <>
          {icon ? <Icon color={textColor} name={icon} size={20} /> : null}
          <Text
            style={[
              theme.buttonText,
              kind === 'gold' && theme.buttonGoldText,
              kind === 'quiet' && theme.buttonQuietText,
            ]}
          >
            {title}
          </Text>
        </>
      )}
    </Pressable>
  )
}

export function Chips<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly T[]
  value: T
  onChange: (value: T) => void
  label: (value: T) => string
}) {
  return (
    <View accessibilityRole="radiogroup" style={theme.chips}>
      {options.map((option) => {
        const on = option === value
        return (
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            key={String(option)}
            onPress={() => onChange(option)}
            style={({ pressed }) => [theme.chip, on && theme.chipOn, pressed && theme.buttonPressed]}
          >
            <Text style={[theme.chipText, on && theme.chipTextOn]}>{label(option)}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/* States ------------------------------------------------------------------------------------ */

const TONES = {
  danger: { fg: colors.danger, bg: colors.dangerSoft, icon: 'alert' },
  warn: { fg: colors.gold, bg: colors.goldSoft, icon: 'alert' },
  success: { fg: colors.green, bg: colors.greenSoft, icon: 'check' },
  info: { fg: colors.textSoft, bg: colors.surface, icon: 'info' },
} as const

/** A tinted line with an icon, for warnings, errors and good news. */
export function Notice({
  tone = 'info',
  children,
  testID,
}: {
  tone?: keyof typeof TONES
  children: ReactNode
  testID?: string
}) {
  const c = TONES[tone]
  return (
    <View
      accessibilityRole={tone === 'danger' ? 'alert' : undefined}
      style={{
        alignItems: 'flex-start',
        backgroundColor: c.bg,
        borderRadius: radius.md,
        flexDirection: 'row',
        gap: space.md,
        padding: space.md,
      }}
    >
      <View style={{ paddingTop: 1 }}>
        <Icon color={c.fg} name={c.icon} size={18} />
      </View>
      <Text
        style={[theme.body, { color: c.fg, flex: 1, fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 }]}
        testID={testID}
      >
        {children}
      </Text>
    </View>
  )
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null
  return <Notice tone="danger">{formatError(error)}</Notice>
}

/** Shown while a saved party or pouch is read back from the phone. */
export function LoadingState({ label = 'One moment…' }: { label?: string }) {
  return (
    <View style={[theme.screen, { alignItems: 'center', gap: space.md, justifyContent: 'center' }]}>
      <ActivityIndicator color={colors.gold} size="large" />
      <Text style={theme.muted}>{label}</Text>
    </View>
  )
}

/** An icon in a soft circle with a title and a line of text, for screens with nothing in them yet. */
export function EmptyState({
  icon,
  title,
  body,
  children,
}: {
  icon: IconName
  title: string
  body?: string
  children?: ReactNode
}) {
  return (
    <View style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xxl }}>
      <View
        style={{
          alignItems: 'center',
          backgroundColor: colors.goldSoft,
          borderRadius: radius.pill,
          height: 72,
          justifyContent: 'center',
          width: 72,
        }}
      >
        <Icon color={colors.gold} name={icon} size={32} />
      </View>
      <Text style={[theme.heading, { textAlign: 'center' }]}>{title}</Text>
      {body ? <Text style={[theme.body, { textAlign: 'center' }]}>{body}</Text> : null}
      {children ? <View style={{ alignSelf: 'stretch', gap: space.sm }}>{children}</View> : null}
    </View>
  )
}

/** A small rounded label, e.g. "Live" or "Devnet". */
export function Badge({ label, tone = 'gold' }: { label: string; tone?: 'gold' | 'green' | 'muted' | 'danger' }) {
  const fg =
    tone === 'green' ? colors.green : tone === 'muted' ? colors.muted : tone === 'danger' ? colors.danger : colors.gold
  const bg =
    tone === 'green'
      ? colors.greenSoft
      : tone === 'muted'
        ? colors.surfaceHigh
        : tone === 'danger'
          ? colors.dangerSoft
          : colors.goldSoft
  return (
    <View
      style={{
        alignItems: 'center',
        alignSelf: 'flex-start',
        backgroundColor: bg,
        borderRadius: radius.pill,
        flexDirection: 'row',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 4,
      }}
    >
      {tone === 'green' || tone === 'danger' ? (
        <View style={{ backgroundColor: fg, borderRadius: 4, height: 7, width: 7 }} />
      ) : null}
      <Text style={[theme.eyebrow, { color: fg, fontSize: 10 }]}>{label}</Text>
    </View>
  )
}

/**
 * A label on the left and its value on the right, for read-outs like a balance. `children` is the
 * value; pass `loading` to show a small spinner in its place.
 */
export function InfoRow({
  label,
  children,
  loading,
  mono,
  tone,
  testID,
}: {
  label: string
  children?: ReactNode
  loading?: boolean
  mono?: boolean
  tone?: 'danger'
  testID?: string
}) {
  return (
    <View style={[theme.row, { minHeight: 28 }]}>
      <Text style={theme.muted}>{label}</Text>
      {loading ? (
        <ActivityIndicator color={colors.gold} size="small" testID={testID ? `${testID}-loading` : undefined} />
      ) : (
        <Text
          numberOfLines={1}
          style={[
            mono ? [theme.mono, { color: colors.text, fontSize: 13 }] : theme.strong,
            { flexShrink: 1, textAlign: 'right' },
            tone === 'danger' ? { color: colors.danger } : null,
          ]}
          testID={testID}
        >
          {children}
        </Text>
      )}
    </View>
  )
}

/* Brand and icons, drawn with react-native-svg so no icon font is needed --------------------- */

/** The Owambe mark: three naira notes fanned like a spray (same drawing as proxy/public/logo.svg). */
export function LogoMark({ size = 48 }: { size?: number }) {
  return (
    <Svg accessibilityLabel="Owambe" height={size} viewBox="0 0 64 64" width={size}>
      <Rect fill={colors.purple} height={64} rx={16} width={64} />
      <G origin="32, 54" rotation={-26}>
        <Rect fill={colors.cream} height={32} rx={3} width={18} x={23} y={20} />
        <Rect {...innerNote} stroke={colors.purple} strokeOpacity={0.25} y={22.5} />
      </G>
      <G origin="32, 54" rotation={26}>
        <Rect fill={colors.green} height={32} rx={3} width={18} x={23} y={20} />
        <Rect {...innerNote} stroke={colors.cream} strokeOpacity={0.45} y={22.5} />
      </G>
      <Rect fill={colors.gold} height={32} rx={3} width={18} x={23} y={18} />
      <Rect {...innerNote} stroke={colors.purple} strokeOpacity={0.35} y={20.5} />
      <G fill="none" stroke={colors.purple} strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.3}>
        <Path d="M28 40.5V27.5l8 13V27.5" />
        <Path d="M25.8 32h12.4M25.8 36h12.4" />
      </G>
      <Path d="M51 6.5l1.6 4.4 4.4 1.6-4.4 1.6L51 18.5l-1.6-4.4-4.4-1.6 4.4-1.6z" fill={colors.gold} />
      <Circle cx={12.5} cy={13} fill={colors.gold} fillOpacity={0.8} r={2} />
    </Svg>
  )
}

const innerNote = { fill: 'none', height: 27, rx: 1.5, strokeWidth: 1.2, width: 13, x: 25.5 }

/** The mark and the wordmark side by side, for the home screen. */
export function Wordmark({ size = 40 }: { size?: number }) {
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: space.md }}>
      <LogoMark size={size} />
      <Text style={{ color: colors.text, fontFamily: fonts.display, fontSize: size * 0.62, letterSpacing: -0.6 }}>
        Owambe
      </Text>
    </View>
  )
}

export type IconName =
  | 'arrow-right'
  | 'alert'
  | 'camera'
  | 'check'
  | 'crown'
  | 'info'
  | 'logout'
  | 'party'
  | 'pen'
  | 'qr'
  | 'refresh'
  | 'send'
  | 'sparkle'
  | 'stop'
  | 'wallet'

const ICONS: Record<IconName, string> = {
  'arrow-right': 'M5 12h14M13 6l6 6-6 6',
  alert: 'M12 8v5M12 16.5v.01M10.3 3.9L2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  camera:
    'M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  crown: 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z',
  info: 'M12 11v6M12 7.5v.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  logout: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10',
  pen: 'M4 20l4-1L19 8a2 2 0 0 0-3-3L5 16l-1 4zM14 7l3 3',
  party: 'M4 20l5-14 9 9-14 5zM14 4c0 2 1 3 3 3M19 9c1.5 0 2 .5 2 2M16 2.5v.01M21 5.5v.01',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2M14 18h2M18 18h2v2h-2z',
  refresh: 'M20 11a8 8 0 0 0-14.6-4.5M4 4v4h4M4 13a8 8 0 0 0 14.6 4.5M20 20v-4h-4',
  send: 'M21 3L10 14M21 3l-7 18-4-7-7-4 18-7z',
  sparkle: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z',
  stop: 'M6 6h12v12H6z',
  wallet: 'M4 7h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7zM4 7l12-3v3M16 13.5h.01',
}

export function Icon({ name, size = 22, color = colors.text }: { name: IconName; size?: number; color?: string }) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <Path d={ICONS[name]} stroke={color} strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.9} />
    </Svg>
  )
}
