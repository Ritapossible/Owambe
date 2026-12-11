import { useState } from 'react'
import { Linking, Pressable, Text } from 'react-native'
import { Address } from '@solana/kit'
import { findUsdcAccount, PartyCode } from '@owambe/core'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Button, Card, EmptyState, ErrorText, Eyebrow, Icon, Notice, Screen } from '@/components/owambe-ui'
import { AppConfig } from '@/constants/app-config'
import { colors, theme } from '@/constants/app-styles'
import { revokeAllowanceInstructions, sendAndConfirmWithWallet } from './pouch-actions'

export function DoneView({
  party,
  guestWallet,
  sweepSignature,
  onAgain,
}: {
  party: PartyCode
  guestWallet: string
  sweepSignature: string | null
  onAgain: () => void
}) {
  const { account, client, sendTransactions } = useSeekerWallet()
  const [busy, setBusy] = useState(false)
  const [revoked, setRevoked] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const sameWallet = account?.address === guestWallet

  async function revoke() {
    setBusy(true)
    setError(null)
    try {
      const guestAta = await findUsdcAccount(guestWallet as Address, AppConfig.usdcMint)
      await sendAndConfirmWithWallet(
        client.rpc,
        sendTransactions,
        revokeAllowanceInstructions(guestWallet as Address, guestAta),
      )
      setRevoked(true)
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen footer={<Button icon="party" kind="gold" onPress={onAgain} title="Spray at another party" />}>
      <EmptyState
        body={`The pouch key is deleted from this phone, so nothing more can be sent.${sweepSignature ? ' Its leftover fee SOL is back in your wallet.' : ''}`}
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
      {sameWallet && !revoked && (
        <Card>
          <Eyebrow color={colors.muted}>Optional</Eyebrow>
          <Text style={theme.body}>
            Clear the leftover permission on your USDC account too. It needs one more wallet approval.
          </Text>
          <Button
            busy={busy}
            kind="quiet"
            onPress={() => void revoke()}
            title={error ? 'Try again' : 'Clear the permission'}
          />
        </Card>
      )}
      {revoked && <Notice tone="success">Permission cleared.</Notice>}
      <ErrorText error={error} />
    </Screen>
  )
}
