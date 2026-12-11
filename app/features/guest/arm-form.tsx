import { useEffect, useState } from 'react'
import { ScrollView, Text, TextInput, View } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import { Address } from '@solana/kit'
import { findUsdcAccount, formatNaira, formatUsdc, nairaToUsdcBaseUnits, PartyCode } from '@owambe/core'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Button, Chips, ErrorText } from '@/components/owambe-ui'
import { RateLine } from '@/features/rate/rate-line'
import { useRate } from '@/features/rate/use-rate'
import { deleteGuestSession, GuestSession, saveGuestSession } from '@/features/party/storage'
import { AppConfig } from '@/constants/app-config'
import { theme } from '@/constants/app-styles'
import { ellipsify } from '@/utils/ellipsify'
import { newPhoneSecret, phoneSignerFromSecret } from './phone-key'
import { armInstructions, sendAndConfirmWithWallet } from './pouch-actions'

export function ArmForm({
  party,
  onArmed,
  onCancel,
}: {
  party: PartyCode
  onArmed: (session: GuestSession) => void
  onCancel: () => void
}) {
  const { account, chain, client, sendTransactions } = useSeekerWallet()
  const rate = useRate()
  const [pouchNaira, setPouchNaira] = useState(AppConfig.pouchChoices[1]!)
  const [noteNaira, setNoteNaira] = useState(AppConfig.noteChoices[2]!)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [atas, setAtas] = useState<{ guest: Address; celebrant: Address }>()

  useEffect(() => {
    if (!account) return
    void Promise.all([
      findUsdcAccount(account.address, AppConfig.usdcMint),
      findUsdcAccount(party.to, AppConfig.usdcMint),
    ]).then(([guest, celebrant]) => setAtas({ guest, celebrant }))
  }, [account, party.to])

  const usdc = useQuery({
    enabled: !!atas,
    queryKey: ['usdc-balance', chain, atas?.guest],
    queryFn: async () => {
      const info = await client.rpc
        .getTokenAccountBalance(atas!.guest, { commitment: 'confirmed' })
        .send()
        .catch(() => null)
      return info ? BigInt(info.value.amount) : 0n
    },
  })

  const ngnPerUsdc = rate.data?.ngnPerUsdc
  const pouchUsdc = ngnPerUsdc ? nairaToUsdcBaseUnits(pouchNaira, ngnPerUsdc) : 0n
  const ownParty = account?.address === party.to
  const tooLittle = usdc.data !== undefined && pouchUsdc > usdc.data
  const ready = !!account && !!atas && !!ngnPerUsdc && !ownParty && !tooLittle

  async function arm() {
    if (!account || !atas || !ngnPerUsdc) return
    setBusy(true)
    setError(null)
    const phoneSecret = newPhoneSecret()
    const signer = await phoneSignerFromSecret(phoneSecret)
    const session: GuestSession = {
      v: 1,
      party,
      guestWallet: account.address,
      phoneSecret,
      phoneKey: signer.address,
      pouchNaira,
      noteNaira,
      sprayerName: name.trim() || undefined,
      noteNo: 0,
      createdAt: Date.now(),
    }
    // Saved before the wallet signs, so the pouch key can never be lost with SOL on it.
    await saveGuestSession(session)
    let askedWallet = false
    try {
      const { instructions } = armInstructions({
        guest: account.address,
        guestAta: atas.guest,
        celebrant: party.to,
        celebrantAta: atas.celebrant,
        mint: AppConfig.usdcMint,
        phoneKey: signer.address,
        pouchNaira,
        ngnPerUsdc,
        partyId: party.partyId,
      })
      askedWallet = true
      const armSignature = await sendAndConfirmWithWallet(client.rpc, sendTransactions, instructions)
      const armed = { ...session, armSignature }
      await saveGuestSession(armed)
      onArmed(armed)
    } catch (e) {
      // Keep the pouch if it may have gone through (SOL arrived, or we just couldn't confirm in time).
      const { value: lamports } = await client.rpc
        .getBalance(signer.address)
        .send()
        .catch(() => ({ value: 0n }))
      const unsure = e instanceof Error && e.message.includes('did not confirm')
      if (lamports > 0n || unsure) {
        onArmed(session)
      } else {
        await deleteGuestSession()
        setError(e)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <ScrollView contentContainerStyle={theme.scroll} style={theme.screen}>
      <Text style={theme.title}>Spray {party.name ?? ellipsify(party.to, 4)}</Text>
      <Text style={theme.body}>
        Fill your pouch once. After that every flick sends one note, with no more wallet pop-ups, and it stops when the
        pouch is empty.
      </Text>

      <View style={theme.card}>
        <Text style={theme.muted}>Pouch</Text>
        <Chips label={formatNaira} onChange={setPouchNaira} options={AppConfig.pouchChoices} value={pouchNaira} />
        <Text style={theme.muted}>Each note</Text>
        <Chips label={formatNaira} onChange={setNoteNaira} options={AppConfig.noteChoices} value={noteNaira} />
        <Text style={theme.body}>
          {ngnPerUsdc
            ? `${formatNaira(pouchNaira)} is ${formatUsdc(pouchUsdc)} USDC right now, about ${Math.floor(pouchNaira / noteNaira)} notes.`
            : 'Waiting for the naira rate…'}
        </Text>
        <RateLine />
        {usdc.data !== undefined && <Text style={theme.muted}>Your wallet has {formatUsdc(usdc.data)} USDC.</Text>}
      </View>

      <TextInput
        accessibilityLabel="Your name on the notes"
        autoCapitalize="words"
        maxLength={24}
        onChangeText={setName}
        placeholder="Your name on the notes (optional)"
        style={theme.input}
        value={name}
      />

      {ownParty && <Text style={theme.danger}>This is your own party code. Use another wallet to spray.</Text>}
      {tooLittle && <Text style={theme.danger}>Your wallet doesn’t have enough USDC for this pouch.</Text>}
      <Button
        busy={busy}
        disabled={!ready}
        kind="gold"
        onPress={() => void arm()}
        title={`Fill pouch with ${formatNaira(pouchNaira)}`}
        testID="arm-pouch"
      />
      <Text style={theme.muted}>
        One wallet approval. Your USDC stays in your wallet; Owambe only gets permission to send up to{' '}
        {formatUsdc(pouchUsdc)} USDC to this celebrant, plus 0.002 SOL for note fees that comes back when you end.
      </Text>
      <ErrorText error={error} />
      <Button kind="quiet" onPress={onCancel} title="Scan a different code" />
    </ScrollView>
  )
}
