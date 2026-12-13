import { Linking, Pressable, Text } from 'react-native'
import { PartyCode } from '@owambe/core'
import { Button, EmptyState, Icon, Screen } from '@/components/owambe-ui'
import { AppConfig } from '@/constants/app-config'
import { colors, theme } from '@/constants/app-styles'

export function DoneView({
  party,
  sweepSignature,
  onAgain,
}: {
  party: PartyCode
  guestWallet: string
  sweepSignature: string | null
  onAgain: () => void
}) {
  return (
    <Screen footer={<Button icon="party" kind="gold" onPress={onAgain} title="Spray at another party" />}>
      <EmptyState
        body={`The pouch key is deleted from this phone, so nothing more can be sent.${sweepSignature ? ' The USDC you didn’t spray and the leftover fee SOL are back in your wallet.' : ''}`}
        icon="sparkle"
        title={`Thanks for spraying ${party.name ?? 'the celebrant'}!`}
      />
      {sweepSignature && (
        <Pressable
          accessibilityRole="link"
          onPress={() =>
            void Linking.openURL(`https://explorer.solana.com/tx/${sweepSignature}${AppConfig.explorerSuffix}`)
          }
          style={({ pressed }) => [theme.card, theme.row, pressed && { opacity: 0.7 }]}
        >
          <Text style={theme.strong}>See the refund on Solana Explorer</Text>
          <Icon color={colors.gold} name="arrow-right" />
        </Pressable>
      )}
    </Screen>
  )
}
