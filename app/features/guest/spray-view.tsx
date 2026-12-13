import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { Alert, Pressable, Switch, Text, View, ViewStyle } from 'react-native'
import * as Haptics from 'expo-haptics'
import { Address, KeyPairSigner, Signature } from '@solana/kit'
import {
  FLICK_BLOCK_MESSAGES,
  findUsdcAccount,
  formatNaira,
  formatUsdc,
  nairaToUsdcBaseUnits,
  usdcBaseUnitsToNaira,
} from '@owambe/core'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Badge, Button, Card, Chips, ErrorText, Eyebrow, Notice, Screen, Stat } from '@/components/owambe-ui'
import { RateLine } from '@/features/rate/rate-line'
import { formatNairaIn, rateAgeMs } from '@/features/rate/rate'
import { useHomeCurrency } from '@/features/rate/use-home-currency'
import { useRate } from '@/features/rate/use-rate'
import { deleteGuestSession, GuestSession, saveGuestSession } from '@/features/party/storage'
import { AppConfig } from '@/constants/app-config'
import { colors, fonts, radius, space, theme } from '@/constants/app-styles'
import { ellipsify } from '@/utils/ellipsify'
import { NETWORK_MESSAGE } from '@/utils/format-error'
import { phoneSignerFromSecret } from './phone-key'
import { emptyPouch, sendAndConfirmWithWallet, topUpInstructions } from './pouch-actions'
import { Sprayer, SprayerRpc } from './sprayer'
import { useFlickSensor } from './use-flick-sensor'
import { usePouch } from './use-pouch'

export function SprayView({
  session,
  onEnded,
}: {
  session: GuestSession
  onEnded: (sweepSignature: string | null) => void
}) {
  const { account, client, sendTransactions } = useSeekerWallet()
  const rate = useRate()
  const [home] = useHomeCurrency()
  const [signer, setSigner] = useState<KeyPairSigner>()
  const [atas, setAtas] = useState<{ guest: Address; celebrant: Address; pouch: Address }>()
  const [holding, setHolding] = useState(false)
  const [tapMode, setTapMode] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [ending, setEnding] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [, rerender] = useReducer((n: number) => n + 1, 0)
  // The session as last saved: note numbers, the running total and top-ups all write through here.
  const saved = useRef(session)
  const [pouchNaira, setPouchNaira] = useState(session.pouchNaira)
  const sprayedBefore = session.sprayedNaira ?? 0
  const [showTopUp, setShowTopUp] = useState(false)
  const [topUpNaira, setTopUpNaira] = useState(AppConfig.pouchChoices[1]!)
  const [toppingUp, setToppingUp] = useState(false)

  useEffect(() => {
    void phoneSignerFromSecret(session.phoneSecret).then(setSigner, setError)
    void Promise.all([
      findUsdcAccount(session.guestWallet as Address, AppConfig.usdcMint),
      findUsdcAccount(session.party.to, AppConfig.usdcMint),
      findUsdcAccount(session.phoneKey as Address, AppConfig.usdcMint),
    ]).then(([guest, celebrant, pouch]) => setAtas({ guest, celebrant, pouch }))
  }, [session])

  const pouch = usePouch({ guestAta: atas?.guest, pouchAta: atas?.pouch, phoneKey: signer?.address, live: !ending })

  const sprayer = useMemo(() => {
    if (!signer || !atas) return null
    const rpc: SprayerRpc = {
      latestBlockhash: async () => (await client.rpc.getLatestBlockhash({ commitment: 'confirmed' }).send()).value,
      send: async (wire) => {
        await client.rpc.sendTransaction(wire, { encoding: 'base64', preflightCommitment: 'confirmed' }).send()
      },
      statuses: async (signatures: Signature[]) =>
        (await client.rpc.getSignatureStatuses(signatures).send()).value.map((s) =>
          s
            ? { err: s.err, landed: s.confirmationStatus === 'confirmed' || s.confirmationStatus === 'finalized' }
            : null,
        ),
    }
    return new Sprayer(
      rpc,
      {
        signer,
        partyId: session.party.partyId,
        sprayerName: session.sprayerName,
        pouchAta: atas.pouch,
        celebrantAta: atas.celebrant,
        mint: AppConfig.usdcMint,
        noteNaira: session.noteNaira,
      },
      session.noteNo,
      {
        onChange: rerender,
        saveNoteNo: (noteNo) => {
          saved.current = { ...saved.current, noteNo }
          return saveGuestSession(saved.current)
        },
      },
    )
  }, [atas, client, session, signer])

  // Follow notes in flight; refresh the pouch when one lands.
  const refetchPouch = pouch.refetch
  useEffect(() => {
    if (!sprayer) return
    const timer = setInterval(() => {
      void sprayer
        .refreshStatuses()
        .then((changed) => (changed ? refetchPouch() : undefined))
        .catch(() => undefined)
    }, 1_500)
    return () => clearInterval(timer)
  }, [refetchPouch, sprayer])

  // Fresh values for the sensor callback without resubscribing on every render.
  const live = useRef({ holding, pouch: pouch.data, rate: rate.data })
  live.current = { holding, pouch: pouch.data, rate: rate.data }

  const spray = useCallback(
    async (pressed: boolean) => {
      const p = live.current.pouch
      if (!sprayer || !p) return
      const result = await sprayer.spray({
        holding: pressed,
        ngnPerUsdc: live.current.rate?.ngnPerUsdc,
        rateAgeMs: rateAgeMs(live.current.rate, Date.now()),
        usdPerUsdc: live.current.rate?.usdPerUsdc,
        remaining: p.remaining,
        balance: p.balance,
        feeLamports: p.feeLamports,
        armed: p.armed,
      })
      if (result.ok) {
        setMessage(null)
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)
      } else if (result.reason === 'send-failed') {
        setMessage(
          result.error === NETWORK_MESSAGE
            ? NETWORK_MESSAGE
            : 'That note didn’t go through. Check your connection and flick again.',
        )
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
      } else if (result.reason !== 'cooldown') {
        setMessage(FLICK_BLOCK_MESSAGES[result.reason])
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
      }
    },
    [sprayer],
  )

  useFlickSensor(holding && !tapMode, () => void spray(live.current.holding))

  async function end() {
    if (!signer) return
    setEnding(true)
    setError(null)
    try {
      // Give notes still in flight a moment to land, so the sweep doesn't race them for fees.
      for (let i = 0; i < 10 && sprayer?.pending.length; i++) {
        await sprayer.refreshStatuses().catch(() => undefined)
        await new Promise((r) => setTimeout(r, 1_000))
      }
      if (!atas) throw new Error('Still reading the pouch. Try again in a moment.')
      const signature = await emptyPouch(client.rpc, signer, {
        guest: session.guestWallet as Address,
        guestAta: atas.guest,
        pouchAta: atas.pouch,
        mint: AppConfig.usdcMint,
      })
      await deleteGuestSession()
      onEnded(signature)
    } catch (e) {
      setError(e)
      setEnding(false)
    }
  }

  async function topUp() {
    const p = pouch.data
    const ngnPerUsdc = rate.data?.ngnPerUsdc
    if (!signer || !atas || !p || !ngnPerUsdc || !account) return
    setToppingUp(true)
    setError(null)
    try {
      const inFlightNow = sprayer?.pending.reduce((sum, n) => sum + n.amount, 0n) ?? 0n
      const instructions = topUpInstructions({
        guest: account.address,
        guestAta: atas.guest,
        pouchAta: atas.pouch,
        mint: AppConfig.usdcMint,
        phoneKey: signer.address,
        addUsdc: nairaToUsdcBaseUnits(topUpNaira, ngnPerUsdc),
        feeLamports: p.feeLamports,
        partyId: session.party.partyId,
      })
      await sendAndConfirmWithWallet(client.rpc, sendTransactions, instructions)
      const leftNow = p.armed ? Math.max(0, usdcBaseUnitsToNaira(p.remaining - inFlightNow, ngnPerUsdc)) : 0
      saved.current = { ...saved.current, pouchNaira: leftNow + topUpNaira }
      await saveGuestSession(saved.current)
      setPouchNaira(leftNow + topUpNaira)
      setShowTopUp(false)
      setMessage(null)
      await pouch.refetch()
    } catch (e) {
      setError(e)
    } finally {
      setToppingUp(false)
    }
  }

  function confirmEnd() {
    Alert.alert(
      'End spraying?',
      'What’s left in the pouch and its fee SOL go back to your wallet, and the pouch key is deleted.',
      [
        { style: 'cancel', text: 'Keep spraying' },
        { text: 'End', onPress: () => void end() },
      ],
    )
  }

  const notes = sprayer?.notes ?? []
  const inFlight = sprayer?.pending.reduce((sum, n) => sum + n.amount, 0n) ?? 0n
  const landedNaira = notes.filter((n) => n.status === 'landed').reduce((sum, n) => sum + n.naira, 0)
  useEffect(() => {
    if (!landedNaira) return
    saved.current = { ...saved.current, sprayedNaira: sprayedBefore + landedNaira }
    void saveGuestSession(saved.current)
  }, [landedNaira, sprayedBefore])
  const sprayedNaira = sprayedBefore + notes.filter((n) => n.status !== 'failed').reduce((sum, n) => sum + n.naira, 0)
  const ngnPerUsdc = rate.data?.ngnPerUsdc
  const left = pouch.data && ngnPerUsdc ? usdcBaseUnitsToNaira(pouch.data.remaining - inFlight, ngnPerUsdc) : null
  const notArmed = pouch.data && !pouch.data.armed
  // No pouch account and no fee SOL: the fill never went through, so nothing left the guest's wallet.
  const neverFilled = notArmed && pouch.data!.feeLamports === 0n
  const homeSprayed = home && sprayedNaira > 0 ? formatNairaIn(sprayedNaira, rate.data, home) : undefined

  const landed = notes.filter((n) => n.status === 'landed').length
  const failed = notes.filter((n) => n.status === 'failed').length
  const leftShare = left === null ? 1 : Math.min(1, Math.max(0, left / pouchNaira))
  const wrongWallet = !!account && account.address !== session.guestWallet
  const topUpUsdc = ngnPerUsdc ? nairaToUsdcBaseUnits(topUpNaira, ngnPerUsdc) : 0n
  const topUpTotal = (pouch.data?.armed ? pouch.data.remaining - inFlight : 0n) + topUpUsdc
  const topUpTooBig = !!pouch.data && topUpUsdc > pouch.data.balance
  const pouchLow =
    !!pouch.data &&
    !!ngnPerUsdc &&
    (!pouch.data.armed || pouch.data.remaining - inFlight < nairaToUsdcBaseUnits(session.noteNaira, ngnPerUsdc) / 2n)

  return (
    <Screen footer={<Button busy={ending} icon="stop" kind="quiet" onPress={confirmEnd} title="End spraying" />}>
      <View style={{ gap: space.sm }}>
        {neverFilled ? <Badge label="Pouch not filled" tone="gold" /> : <Badge label="Pouch filled" tone="green" />}
        <Text accessibilityRole="header" style={theme.title}>
          Spraying {session.party.name ?? ellipsify(session.party.to, 4)}
        </Text>
      </View>

      <Card>
        <View style={theme.row}>
          <View style={{ flex: 1 }}>
            <Stat label="Sprayed" testID="sprayed-total" value={formatNaira(sprayedNaira)} />
            {homeSprayed ? (
              <Text style={theme.muted} testID="sprayed-home">
                about {homeSprayed}
              </Text>
            ) : null}
          </View>
          <View style={{ flex: 1 }}>
            <Stat
              align="right"
              color={colors.text}
              label="Left in pouch"
              size="md"
              value={left === null ? '…' : formatNaira(Math.max(0, left))}
            />
          </View>
        </View>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={track}>
          <View style={[bar, { width: `${Math.round(leftShare * 100)}%` }]} />
        </View>
      </Card>

      <View style={{ alignItems: 'center', paddingVertical: space.sm }}>
        <View style={[halo, holding && { borderColor: colors.gold, transform: [{ scale: 1.04 }] }]}>
          <Pressable
            accessibilityHint={tapMode ? 'Sends one note' : 'Hold, then flick the phone to send notes'}
            accessibilityLabel={tapMode ? `Spray a ${formatNaira(session.noteNaira)} note` : 'Hold to spray'}
            accessibilityRole="button"
            disabled={ending || !sprayer}
            onPress={tapMode ? () => void spray(true) : undefined}
            onPressIn={
              tapMode
                ? undefined
                : () => {
                    setHolding(true)
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
                  }
            }
            onPressOut={tapMode ? undefined : () => setHolding(false)}
            style={({ pressed }) => [
              sprayButton,
              { backgroundColor: holding ? colors.goldDeep : colors.gold },
              pressed && tapMode && { transform: [{ scale: 0.97 }] },
              (ending || !sprayer) && { opacity: 0.5 },
            ]}
            testID="spray-button"
          >
            <View style={noteFace}>
              <Text style={theme.eyebrow}>Each note</Text>
              <Text style={{ color: colors.purple, fontFamily: fonts.display, fontSize: 40, letterSpacing: -1 }}>
                {formatNaira(session.noteNaira)}
              </Text>
              <Text style={{ color: colors.purple, fontFamily: fonts.bold, fontSize: 16, textAlign: 'center' }}>
                {tapMode ? 'Tap to spray' : holding ? 'Flick to spray!' : 'Hold, then flick'}
              </Text>
            </View>
          </Pressable>
        </View>
      </View>

      {showTopUp ? (
        <Card>
          <Eyebrow color={colors.muted}>Top up pouch</Eyebrow>
          <Chips label={formatNaira} onChange={setTopUpNaira} options={AppConfig.pouchChoices} value={topUpNaira} />
          <Text style={theme.muted}>
            One wallet approval sends {formatUsdc(topUpUsdc)} USDC more into the pouch, {formatUsdc(topUpTotal)} USDC in
            all. What you don’t spray comes back when you end.
          </Text>
          {wrongWallet && (
            <Notice tone="danger">
              Connect the wallet that filled this pouch ({ellipsify(session.guestWallet, 4)}) to top it up.
            </Notice>
          )}
          {!account && <Notice tone="warn">Connect your wallet on the home screen to top up.</Notice>}
          {topUpTooBig && (
            <Notice tone="danger">
              Your wallet has {formatUsdc(pouch.data!.balance)} USDC, not enough for this top-up.
            </Notice>
          )}
          <Button
            busy={toppingUp}
            disabled={!account || wrongWallet || topUpTooBig || !ngnPerUsdc || !!sprayer?.pending.length}
            icon="wallet"
            kind="gold"
            onPress={() => void topUp()}
            testID="top-up-confirm"
            title={`Add ${formatNaira(topUpNaira)} to the pouch`}
          />
          <Button kind="quiet" onPress={() => setShowTopUp(false)} title="Not now" />
        </Card>
      ) : (
        <Button
          icon="wallet"
          kind={pouchLow ? 'gold' : 'quiet'}
          onPress={() => setShowTopUp(true)}
          testID="top-up"
          title="Top up pouch"
        />
      )}

      <View style={[theme.card, theme.row, { paddingVertical: space.md }]}>
        <Text style={theme.strong}>Tap instead of flick</Text>
        <Switch
          accessibilityLabel="Tap instead of flick"
          ios_backgroundColor={colors.surfaceHigh}
          onValueChange={setTapMode}
          testID="tap-mode"
          thumbColor={tapMode ? colors.gold : colors.cream}
          trackColor={{ false: colors.surfaceHigh, true: colors.goldDeep }}
          value={tapMode}
        />
      </View>

      {neverFilled ? (
        <Notice testID="never-filled" tone="danger">
          Your pouch didn’t go through, so nothing left your wallet. Tap End spraying, then fill a new pouch.
        </Notice>
      ) : notArmed ? (
        <Notice tone="danger">This pouch has no USDC account on chain. End it to get its fee SOL back.</Notice>
      ) : null}
      {message ? <Notice tone="warn">{message}</Notice> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        <Badge label={`${landed} landed`} tone="green" />
        <Badge label={`${sprayer?.pending.length ?? 0} on the way`} tone="muted" />
        {failed ? <Badge label={`${failed} didn’t go`} tone="gold" /> : null}
      </View>
      <RateLine />
      <ErrorText error={error} />
    </Screen>
  )
}

const track: ViewStyle = {
  backgroundColor: colors.surfaceHigh,
  borderRadius: radius.pill,
  height: 8,
  overflow: 'hidden',
}
const bar: ViewStyle = { backgroundColor: colors.gold, borderRadius: radius.pill, height: 8 }

const halo: ViewStyle = {
  borderColor: colors.goldSoft,
  borderRadius: radius.pill,
  borderWidth: 10,
  padding: 8,
  width: '86%',
}

const sprayButton: ViewStyle = {
  alignItems: 'center',
  aspectRatio: 1,
  borderRadius: radius.pill,
  elevation: 8,
  justifyContent: 'center',
  shadowColor: colors.gold,
  shadowOpacity: 0.45,
  shadowRadius: 24,
}

/** A paper-note outline inside the coin, like the notes on the landing page. */
const noteFace: ViewStyle = {
  alignItems: 'center',
  borderColor: 'rgba(59,10,87,0.35)',
  borderRadius: 10,
  borderStyle: 'dashed',
  borderWidth: 1.5,
  gap: 2,
  paddingHorizontal: space.xl,
  paddingVertical: space.lg,
}
