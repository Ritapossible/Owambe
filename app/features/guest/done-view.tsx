import { useState } from 'react'
import { Linking, ScrollView, Text } from 'react-native'
import { Address } from '@solana/kit'
import { findUsdcAccount, PartyCode } from '@owambe/core'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Button, ErrorText } from '@/components/owambe-ui'
import { AppConfig } from '@/constants/app-config'
import { theme } from '@/constants/app-styles'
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
    <ScrollView contentContainerStyle={theme.scroll} style={theme.screen}>
      <Text style={theme.title}>Thanks for spraying {party.name ?? 'the celebrant'}!</Text>
      <Text style={theme.body}>
        The pouch key is deleted from this phone, so nothing more can be sent.
        {sweepSignature ? ' Its leftover fee SOL is back in your wallet.' : ''}
      </Text>
      {sweepSignature && (
        <Text
          onPress={() =>
            void Linking.openURL(`https://explorer.solana.com/tx/${sweepSignature}${AppConfig.explorerSuffix}`)
          }
          style={theme.link}
        >
          See the refund on Solana Explorer
        </Text>
      )}
      {sameWallet && !revoked && (
        <>
          <Text style={theme.muted}>
            Optional: clear the leftover permission on your USDC account too. It needs one more wallet approval.
          </Text>
          <Button busy={busy} kind="quiet" onPress={() => void revoke()} title="Clear the permission" />
        </>
      )}
      {revoked && <Text style={theme.body}>Permission cleared.</Text>}
      <ErrorText error={error} />
      <Button kind="gold" onPress={onAgain} title="Spray at another party" />
    </ScrollView>
  )
}
