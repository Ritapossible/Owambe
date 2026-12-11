import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { colors, theme } from '@/constants/app-styles'

export function Button({
  title,
  onPress,
  disabled,
  busy,
  kind = 'primary',
  testID,
}: {
  title: string
  onPress: () => void
  disabled?: boolean
  busy?: boolean
  kind?: 'primary' | 'gold' | 'quiet'
  testID?: string
}) {
  const off = disabled || busy
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={onPress}
      style={[
        theme.button,
        kind === 'gold' && theme.buttonGold,
        kind === 'quiet' && theme.buttonQuiet,
        off && theme.buttonDisabled,
      ]}
      testID={testID}
    >
      {busy ? (
        <ActivityIndicator color={kind === 'primary' ? colors.cream : colors.purple} />
      ) : (
        <Text
          style={[theme.buttonText, kind === 'gold' && theme.buttonGoldText, kind === 'quiet' && theme.buttonQuietText]}
        >
          {title}
        </Text>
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
    <View style={theme.chips}>
      {options.map((option) => {
        const on = option === value
        return (
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            key={String(option)}
            onPress={() => onChange(option)}
            style={[theme.chip, on && theme.chipOn]}
          >
            <Text style={[theme.chipText, on && theme.chipTextOn]}>{label(option)}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null
  const message = error instanceof Error ? error.message : String(error)
  return <Text style={theme.danger}>{message}</Text>
}
