import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { Alert, Pressable, ScrollView, Switch, Text, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import { Address, KeyPairSigner, Signature } from '@solana/kit'
import { FLICK_BLOCK_MESSAGES, findUsdcAccount, formatNaira, usdcBaseUnitsToNaira } from '@owambe/core'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Button, ErrorText } from '@/components/owambe-ui'
import { RateLine } from '@/features/rate/rate-line'
import { rateAgeMs } from '@/features/rate/rate'
import { useRate } from '@/features/rate/use-rate'
import { deleteGuestSession, GuestSession, saveGuestSession } from '@/features/party/storage'
import { AppConfig } from '@/constants/app-config'
import { colors, theme } from '@/constants/app-styles'
import { ellipsify } from '@/utils/ellipsify'
import { phoneSignerFromSecret } from './phone-key'
import { sweepPouchKey } from './pouch-actions'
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
  const { client } = useSeekerWallet()
  const rate = useRate()
  const [signer, setSigner] = useState<KeyPairSigner>()
  const [atas, setAtas] = useState<{ guest: Address; celebrant: Address }>()
  const [holding, setHolding] = useState(false)
  const [tapMode, setTapMode] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [ending, setEnding] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [, rerender] = useReducer((n: number) => n + 1, 0)

  useEffect(() => {
    void phoneSignerFromSecret(session.phoneSecret).then(setSigner, setError)
    void Promise.all([
      findUsdcAccount(session.guestWallet as Address, AppConfig.usdcMint),
      findUsdcAccount(session.party.to, AppConfig.usdcMint),
    ]).then(([guest, celebrant]) => setAtas({ guest, celebrant }))
  }, [session])

  const pouch = usePouch({ guestAta: atas?.guest, phoneKey: signer?.address, live: !ending })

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
        guestAta: atas.guest,
        celebrantAta: atas.celebrant,
        mint: AppConfig.usdcMint,
        noteNaira: session.noteNaira,
      },
      session.noteNo,
      {
        onChange: rerender,
        saveNoteNo: (noteNo) => saveGuestSession({ ...session, noteNo }),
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
        remaining: p.remaining,
        balance: p.balance,
        feeLamports: p.feeLamports,
        armed: p.armed,
      })
      if (result.ok) {
        setMessage(null)
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)
      } else if (result.reason === 'send-failed') {
        setMessage('That note didn’t go through. Check your connection and flick again.')
      } else if (result.reason !== 'cooldown') {
        setMessage(FLICK_BLOCK_MESSAGES[result.reason])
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
      const signature = await sweepPouchKey(client.rpc, signer, session.guestWallet as Address)
      await deleteGuestSession()
      onEnded(signature)
    } catch (e) {
      setError(e)
      setEnding(false)
    }
  }

  function confirmEnd() {
    Alert.alert(
      'End spraying?',
      'The fee SOL left on this phone goes back to your wallet and the pouch key is deleted.',
      [
        { style: 'cancel', text: 'Keep spraying' },
        { text: 'End', onPress: () => void end() },
      ],
    )
  }

  const notes = sprayer?.notes ?? []
  const inFlight = sprayer?.pending.reduce((sum, n) => sum + n.amount, 0n) ?? 0n
  const sprayedNaira = notes.filter((n) => n.status !== 'failed').reduce((sum, n) => sum + n.naira, 0)
  const ngnPerUsdc = rate.data?.ngnPerUsdc
  const left = pouch.data && ngnPerUsdc ? usdcBaseUnitsToNaira(pouch.data.remaining - inFlight, ngnPerUsdc) : null
  const notArmed = pouch.data && !pouch.data.armed

  return (
    <ScrollView contentContainerStyle={theme.scroll} style={theme.screen}>
      <Text style={theme.title}>Spraying {session.party.name ?? ellipsify(session.party.to, 4)}</Text>

      <View style={theme.row}>
        <View>
          <Text style={theme.muted}>Sprayed</Text>
          <Text style={[theme.bigNumber, { fontSize: 36 }]} testID="sprayed-total">
            {formatNaira(sprayedNaira)}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={theme.muted}>Left in pouch</Text>
          <Text style={[theme.bigNumber, { fontSize: 28 }]}>
            {left === null ? '…' : formatNaira(Math.max(0, left))}
          </Text>
        </View>
      </View>

      <Pressable
        accessibilityHint={tapMode ? 'Sends one note' : 'Hold, then flick the phone to send notes'}
        accessibilityLabel={tapMode ? `Spray a ${formatNaira(session.noteNaira)} note` : 'Hold to spray'}
        accessibilityRole="button"
        disabled={ending || !sprayer}
        onPress={tapMode ? () => void spray(true) : undefined}
        onPressIn={tapMode ? undefined : () => setHolding(true)}
        onPressOut={tapMode ? undefined : () => setHolding(false)}
        style={{
          alignItems: 'center',
          aspectRatio: 1,
          backgroundColor: holding ? colors.goldDeep : colors.gold,
          borderRadius: 999,
          justifyContent: 'center',
          marginHorizontal: 24,
        }}
        testID="spray-button"
      >
        <Text style={{ color: colors.purple, fontSize: 30, fontWeight: '900' }}>{formatNaira(session.noteNaira)}</Text>
        <Text style={{ color: colors.purple, fontSize: 16, fontWeight: '700', textAlign: 'center' }}>
          {tapMode ? 'Tap to spray' : holding ? 'Flick to spray!' : 'Hold, then flick'}
        </Text>
      </Pressable>

      <View style={theme.row}>
        <Text style={theme.body}>Tap instead of flick</Text>
        <Switch
          accessibilityLabel="Tap instead of flick"
          onValueChange={setTapMode}
          testID="tap-mode"
          value={tapMode}
        />
      </View>

      {notArmed && <Text style={theme.danger}>This pouch isn’t active on chain. End it to get its fee SOL back.</Text>}
      {message ? <Text style={theme.body}>{message}</Text> : null}
      <Text style={theme.muted}>
        {notes.filter((n) => n.status === 'landed').length} landed · {sprayer?.pending.length ?? 0} on the way
        {notes.some((n) => n.status === 'failed')
          ? ` · ${notes.filter((n) => n.status === 'failed').length} didn’t go`
          : ''}
      </Text>
      <RateLine />
      <ErrorText error={error} />
      <Button busy={ending} kind="quiet" onPress={confirmEnd} title="End spraying" />
    </ScrollView>
  )
}
