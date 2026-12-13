import { useEffect, useState } from 'react'
import { Text, TextInput } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import { Address, getBase64Encoder } from '@solana/kit'
import {
  DEFAULT_FEE_FUND_LAMPORTS,
  FLICK_BLOCK_MESSAGES,
  findUsdcAccount,
  formatNaira,
  formatUsdc,
  MAX_RATE_AGE_MS,
  nairaToUsdcBaseUnits,
  PartyCode,
  readPouch,
  TOKEN_ACCOUNT_RENT_LAMPORTS,
  usdcOnPeg,
} from '@owambe/core'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Button, Card, Chips, Divider, ErrorText, Eyebrow, Notice, Screen, ScreenTitle } from '@/components/owambe-ui'
import { RateLine } from '@/features/rate/rate-line'
import { formatNairaIn, HOME_CURRENCIES, HomeCurrency, rateAgeMs } from '@/features/rate/rate'
import { useHomeCurrency } from '@/features/rate/use-home-currency'
import { useRate } from '@/features/rate/use-rate'
import { deleteGuestSession, GuestSession, saveGuestSession } from '@/features/party/storage'
import { AppConfig } from '@/constants/app-config'
import { colors, placeholderColor, theme } from '@/constants/app-styles'
import { ellipsify } from '@/utils/ellipsify'
import { isWalletError, refusedBeforeSending } from '@/utils/format-error'
import { newPhoneSecret, phoneSignerFromSecret } from './phone-key'
import { armInstructions, sendAndConfirmWithWallet } from './pouch-actions'

const HOME_CHOICES = ['ngn', ...(Object.keys(HOME_CURRENCIES) as HomeCurrency[])] as const

/** Headroom for the transaction fee and priority fee. */
const FEE_HEADROOM_LAMPORTS = 100_000n

/**
 * Devnet SOL the guest's wallet needs to fill a pouch: the note-fee fund, the pouch's own USDC account (its rent
 * comes back when the pouch is emptied), maybe the celebrant's USDC account, and fees.
 */
export function solNeededToArm(celebrantHasUsdcAccount: boolean): bigint {
  return (
    DEFAULT_FEE_FUND_LAMPORTS +
    TOKEN_ACCOUNT_RENT_LAMPORTS +
    (celebrantHasUsdcAccount ? 0n : TOKEN_ACCOUNT_RENT_LAMPORTS) +
    FEE_HEADROOM_LAMPORTS
  )
}

function formatSol(lamports: bigint): string {
  return (Number(lamports) / 1e9).toFixed(4).replace(/0+$/, '').replace(/\.$/, '')
}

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
  const [home, setHome] = useHomeCurrency()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [atas, setAtas] = useState<{ guest: Address; celebrant: Address }>()
  // Ticks so a rate that stops refreshing goes stale on screen too, not only on the next fetch.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!account) return
    void Promise.all([
      findUsdcAccount(account.address, AppConfig.usdcMint),
      findUsdcAccount(party.to, AppConfig.usdcMint),
    ]).then(([guest, celebrant]) => setAtas({ guest, celebrant }))
  }, [account, party.to])

  // The guest's USDC balance.
  const usdcAccount = useQuery({
    enabled: !!atas,
    queryKey: ['usdc-account', chain, atas?.guest],
    queryFn: async () => {
      const info = await client.rpc
        .getAccountInfo(atas!.guest, { commitment: 'confirmed', encoding: 'base64' })
        .send()
        .catch(() => null)
      if (!info?.value) return { balance: 0n, delegate: null, delegatedAmount: 0n }
      return readPouch(getBase64Encoder().encode(info.value.data[0]))
    },
  })
  // The guest's SOL, checked before the wallet opens: with too little, Solana refuses the pouch outright.
  const sol = useQuery({
    enabled: !!account && !!atas,
    queryKey: ['arm-sol', chain, account?.address, atas?.celebrant],
    queryFn: async () => {
      const [{ value: lamports }, celebrant] = await Promise.all([
        client.rpc.getBalance(account!.address, { commitment: 'confirmed' }).send(),
        client.rpc.getAccountInfo(atas!.celebrant, { commitment: 'confirmed', encoding: 'base64' }).send(),
      ])
      return { lamports, needed: solNeededToArm(!!celebrant.value) }
    },
  })
  const tooLittleSol = !!sol.data && sol.data.lamports < sol.data.needed
  const balance = usdcAccount.data?.balance

  // Same rule as a flick: no pouch sized with a rate older than five minutes.
  const rateFresh = rateAgeMs(rate.data, now) <= MAX_RATE_AGE_MS
  const ngnPerUsdc = rate.data?.ngnPerUsdc
  const pouchUsdc = ngnPerUsdc ? nairaToUsdcBaseUnits(pouchNaira, ngnPerUsdc) : 0n
  const ownParty = account?.address === party.to
  const tooLittle = balance !== undefined && pouchUsdc > balance
  // CoinGecko's dollar price of USDC: a pouch isn't filled while USDC is off its $1 peg.
  const onPeg = usdcOnPeg(rate.data?.usdPerUsdc)
  const ready = !!account && !!atas && !!ngnPerUsdc && rateFresh && onPeg && !ownParty && !tooLittle && !tooLittleSol

  async function arm() {
    if (!account || !atas || !ngnPerUsdc) return
    if (rateAgeMs(rate.data, Date.now()) > MAX_RATE_AGE_MS || !usdcOnPeg(rate.data?.usdPerUsdc)) return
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
      const pouchAta = await findUsdcAccount(signer.address, AppConfig.usdcMint)
      const { instructions } = armInstructions({
        guest: account.address,
        guestAta: atas.guest,
        pouchAta,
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
      // The pouch key is only thrown away when the fill surely didn't happen: the wallet said no, or
      // Solana refused it before it ran. A network failure after the wallet signed may still land, and
      // deleting the key then would strand the pouch's USDC, so the pouch screen checks the chain instead.
      const { value: lamports } = await client.rpc
        .getBalance(signer.address)
        .send()
        .catch(() => ({ value: 0n }))
      const surelyNotSent = !askedWallet || refusedBeforeSending(e) || isWalletError(e)
      if (lamports > 0n || !surelyNotSent) {
        onArmed(session)
      } else {
        await deleteGuestSession()
        setError(e)
        void sol.refetch()
      }
    } finally {
      setBusy(false)
    }
  }

  const quote =
    ngnPerUsdc && rateFresh
      ? `${formatNaira(pouchNaira)} is ${formatUsdc(pouchUsdc)} USDC right now, about ${Math.floor(pouchNaira / noteNaira)} notes.`
      : ngnPerUsdc
        ? 'Waiting for a fresh naira rate…'
        : 'Waiting for the naira rate…'
  const homeValue = home && rateFresh ? formatNairaIn(pouchNaira, rate.data, home) : undefined
  const homeNote = home && rateFresh ? formatNairaIn(noteNaira, rate.data, home) : undefined

  return (
    <Screen
      footer={
        <Button
          busy={busy}
          disabled={!ready}
          icon={error ? 'refresh' : 'wallet'}
          kind="gold"
          onPress={() => void arm()}
          testID="arm-pouch"
          title={error ? 'Try again' : `Fill pouch with ${formatNaira(pouchNaira)}`}
        />
      }
    >
      <ScreenTitle
        body="Fill your pouch once. After that every flick sends one note, with no more wallet pop-ups, and it stops when the pouch is empty."
        eyebrow="Fill your pouch"
        title={`Spray ${party.name ?? ellipsify(party.to, 4)}`}
      />

      <Card>
        <Eyebrow color={colors.muted}>Pouch</Eyebrow>
        <Chips label={formatNaira} onChange={setPouchNaira} options={AppConfig.pouchChoices} value={pouchNaira} />
        <Eyebrow color={colors.muted}>Each note</Eyebrow>
        <Chips label={formatNaira} onChange={setNoteNaira} options={AppConfig.noteChoices} value={noteNaira} />
        <Divider />
        <Text style={ngnPerUsdc && rateFresh ? theme.strong : theme.muted}>{quote}</Text>
        {homeValue && homeNote ? (
          <Text style={theme.body} testID="home-value">
            That’s about {homeValue} in {HOME_CURRENCIES[home!].name.toLowerCase()}s, {homeNote} a note.
          </Text>
        ) : null}
        <RateLine />
        {balance !== undefined && <Text style={theme.muted}>Your wallet has {formatUsdc(balance)} USDC.</Text>}
      </Card>

      <Card>
        <Eyebrow color={colors.muted}>Also show in</Eyebrow>
        <Chips
          label={(code: HomeCurrency | 'ngn') => (code === 'ngn' ? 'Naira only' : code.toUpperCase())}
          onChange={(code) => setHome(code === 'ngn' ? null : code)}
          options={HOME_CHOICES}
          value={home ?? 'ngn'}
        />
      </Card>

      <Card>
        <Eyebrow color={colors.muted}>Your name on the notes</Eyebrow>
        <TextInput
          accessibilityLabel="Your name on the notes"
          autoCapitalize="words"
          maxLength={24}
          onChangeText={setName}
          placeholder="Optional, e.g. Ada"
          placeholderTextColor={placeholderColor}
          style={theme.input}
          value={name}
        />
      </Card>

      {!onPeg && (
        <Notice testID="usdc-off-peg" tone="danger">
          {FLICK_BLOCK_MESSAGES['usdc-off-peg']}
        </Notice>
      )}
      {ownParty && <Notice tone="danger">This is your own party code. Use another wallet to spray.</Notice>}
      {tooLittle && <Notice tone="danger">Your wallet doesn’t have enough USDC for this pouch.</Notice>}
      {tooLittleSol && (
        <Notice testID="needs-sol" tone="danger">
          Your wallet has {formatSol(sol.data!.lamports)} SOL, and filling a pouch needs about{' '}
          {formatSol(sol.data!.needed)} SOL on devnet for fees. Get free devnet SOL at faucet.solana.com for{' '}
          {ellipsify(account!.address, 4)}, then come back.
        </Notice>
      )}
      <Notice>
        One wallet approval sends {pouchUsdc > 0n ? `${formatUsdc(pouchUsdc)} USDC` : 'the pouch'} into a pouch on this
        phone, plus 0.002 SOL for note fees. Each note then goes to this celebrant with no more pop-ups. End spraying
        sends back what you didn’t spray and the fee SOL.
      </Notice>
      <Notice testID="phantom-tip">
        Phantom may show a red fee warning and call the token “Unknown”: that is devnet USDC. Its SOL line is a few
        thousandths of SOL, mostly the pouch’s note-fee fund, which comes back when you end; the network fee itself is
        about 0.000006 SOL. Tap Confirm within a minute.
      </Notice>
      <Notice tone="warn">
        Don’t uninstall Owambe before you end spraying: the pouch key lives only on this phone.
      </Notice>
      <ErrorText error={error} />
      <Button kind="quiet" onPress={onCancel} title="Scan a different code" />
    </Screen>
  )
}
