import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Linking, Pressable, Share, Text, TextInput, View, ViewStyle } from 'react-native'
import * as Haptics from 'expo-haptics'
import QRCode from 'react-native-qrcode-svg'
import { Address } from '@solana/kit'
import { useQuery } from '@tanstack/react-query'
import {
  encodePartyCode,
  findUsdcAccount,
  formatNaira,
  formatUsdc,
  newPartyId,
  RecentParty,
  recentParties,
  thenAndNow,
} from '@owambe/core'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import {
  Badge,
  Button,
  Card,
  Divider,
  EmptyState,
  ErrorText,
  Eyebrow,
  Icon,
  LoadingState,
  Notice,
  Screen,
  ScreenTitle,
  Stat,
} from '@/components/owambe-ui'
import { AccountFeatureConnect } from '@/features/account/account-feature-connect'
import { RateLine } from '@/features/rate/rate-line'
import { deleteHostSession, HostSession, loadHostSession, saveHostSession } from '@/features/party/storage'
import { AppConfig } from '@/constants/app-config'
import { colors, placeholderColor, radius, space, theme } from '@/constants/app-styles'
import { useRate, useRateHistory } from '@/features/rate/use-rate'
import { describeNairaMove, Rate } from '@/features/rate/rate'
import { RateChart } from '@/features/rate/rate-chart'
import { noteColor } from './drops'
import { FallingNotes } from './falling-notes'
import { usePartyFeed } from './use-party-feed'

export function HostScreen() {
  const { account, chain, client } = useSeekerWallet()
  const [session, setSession] = useState<HostSession | null | undefined>(undefined)
  const [ended, setEnded] = useState<HostSession | null>(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [celebrantAta, setCelebrantAta] = useState<Address>()

  useEffect(() => {
    void loadHostSession().then(setSession)
  }, [])

  const party = session ?? ended
  useEffect(() => {
    if (!party) return
    void findUsdcAccount(party.wallet as Address, AppConfig.usdcMint).then(setCelebrantAta)
  }, [party])

  // The celebrant's own rate: each note's naira value is checked against it (see priceNotes).
  const rate = useRate()
  const {
    notes,
    totals,
    error: feedError,
    catchingUp,
  } = usePartyFeed({
    celebrantAta: party ? celebrantAta : undefined,
    partyId: party?.partyId,
    startedAt: party?.startedAt,
    referenceRate: rate.data?.ngnPerUsdc,
  })

  // What the night's USDC was worth in naira as it landed, against today's CoinGecko rate.
  const summary = useMemo(
    () => (rate.data && !rate.data.stale ? thenAndNow(notes, rate.data.ngnPerUsdc, rate.data.ngnPerUsdc) : null),
    [notes, rate.data],
  )

  // A little buzz for every note that lands.
  const seen = useRef(0)
  useEffect(() => {
    if (totals.notes > seen.current && session) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    seen.current = totals.notes
  }, [session, totals.notes])

  const code = useMemo(
    () => (party ? encodePartyCode({ to: party.wallet as Address, partyId: party.partyId, name: party.name }) : ''),
    [party],
  )

  async function start() {
    if (!account) return
    setBusy(true)
    setError(null)
    try {
      // No wallet approval: the first guest's pouch opens this wallet's USDC account (an idempotent
      // create in the same transaction), so the celebrant only needs to be connected.
      const partyId = newPartyId()
      const next: HostSession = {
        v: 1,
        partyId,
        name: name.trim() || undefined,
        wallet: account.address,
        startedAt: Date.now(),
      }
      await saveHostSession(next)
      setEnded(null)
      setSession(next)
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  // Parties this wallet's USDC account has seen, read from memos on chain. A reinstall wipes the saved
  // party, but the notes stay on chain, so the celebrant can open that party's live total again.
  const recent = useQuery({
    enabled: !!account && session === null && !ended,
    queryKey: ['recent-parties', chain, account?.address],
    queryFn: async () => {
      const ata = await findUsdcAccount(account!.address, AppConfig.usdcMint)
      const sigs = await client.rpc.getSignaturesForAddress(ata, { commitment: 'confirmed', limit: 100 }).send()
      return recentParties(sigs).slice(0, 3)
    },
  })

  async function reopen(found: RecentParty) {
    if (!account) return
    const next: HostSession = {
      v: 1,
      partyId: found.partyId,
      name: name.trim() || undefined,
      wallet: account.address,
      // A minute before its first transaction, so the live total picks up every note.
      startedAt: found.firstSeenSec ? (found.firstSeenSec - 60) * 1000 : Date.now() - 24 * 3600 * 1000,
    }
    await saveHostSession(next)
    setEnded(null)
    setSession(next)
  }

  function end() {
    Alert.alert(
      'End the party?',
      'Guests won’t be able to scan this code any more. What you received stays in your wallet.',
      [
        { style: 'cancel', text: 'Keep partying' },
        {
          style: 'destructive',
          text: 'End party',
          onPress: () => {
            void deleteHostSession().then(() => {
              setEnded(session ?? null)
              setSession(null)
            })
          },
        },
      ],
    )
  }

  if (session === undefined) return <LoadingState label="Opening your party…" />

  if (!party) {
    return (
      <Screen>
        <ScreenTitle
          body="You’ll get a party code for guests to scan. Every note they spray lands in your wallet as USDC, and you watch the total grow here."
          eyebrow="Celebrant"
          title="Start your party"
        />
        {account ? (
          <>
            <Card>
              <Eyebrow color={colors.muted}>Name on your party</Eyebrow>
              <TextInput
                accessibilityLabel="Name to show guests"
                autoCapitalize="words"
                maxLength={24}
                onChangeText={setName}
                placeholder="e.g. Tolu at 30"
                placeholderTextColor={placeholderColor}
                style={theme.input}
                value={name}
              />
              <Text style={theme.muted}>Guests see this when they scan your code. You can leave it empty.</Text>
            </Card>
            <Steps />
            <ErrorText error={error} />
            <Button
              busy={busy}
              icon={error ? 'refresh' : 'party'}
              kind="gold"
              onPress={() => void start()}
              testID="start-party"
              title={error ? 'Try again' : 'Start the party'}
            />
            <Text style={[theme.muted, { textAlign: 'center' }]}>
              No approval needed. The first guest’s pouch opens your USDC account.
            </Text>
            {recent.data?.length ? (
              <Card>
                <Eyebrow color={colors.muted}>Your recent parties</Eyebrow>
                <Text style={theme.muted}>
                  Found on Solana from your wallet’s USDC account. Reopen one to see its total and keep receiving.
                </Text>
                {recent.data.map((p) => (
                  <Button
                    icon="party"
                    key={p.partyId}
                    kind="quiet"
                    onPress={() => void reopen(p)}
                    testID={`reopen-${p.partyId}`}
                    title={`Reopen ${p.partyId}${p.notes ? ` · ${p.notes} note${p.notes === 1 ? '' : 's'}` : ''}${
                      p.firstSeenSec ? ` · ${shortDate(p.firstSeenSec)}` : ''
                    }`}
                  />
                ))}
              </Card>
            ) : null}
          </>
        ) : (
          <EmptyState
            body="Your wallet is where the sprayed notes land."
            icon="wallet"
            title="Connect your wallet first"
          >
            <AccountFeatureConnect />
          </EmptyState>
        )}
      </Screen>
    )
  }

  return (
    <Screen
      footer={
        session ? (
          <Button icon="stop" kind="quiet" onPress={end} title="End the party" />
        ) : (
          <Button icon="party" kind="gold" onPress={() => setEnded(null)} title="Start a new party" />
        )
      }
      overlay={<FallingNotes enabled={!!session} notes={notes} />}
    >
      <View style={{ gap: space.sm }}>
        {session ? <Badge label="Live" tone="green" /> : <Badge label="Ended" tone="muted" />}
        <Text accessibilityRole="header" style={theme.title}>
          {party.name ?? 'Your party'}
        </Text>
      </View>

      {session ? (
        <Card paper>
          <QRCode backgroundColor={colors.cream} color={colors.purple} size={232} value={code} />
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: space.sm }}>
            <Icon color={colors.inkMuted} name="qr" size={18} />
            <Text style={[theme.muted, { color: colors.inkMuted }]}>Guests scan this in Owambe to spray you</Text>
          </View>
        </Card>
      ) : null}
      {session ? (
        <Button
          icon="send"
          kind="quiet"
          onPress={() => void Share.share({ message: shareMessage(party.name, code) }).catch(() => undefined)}
          testID="share-code"
          title="Share party code"
        />
      ) : (
        <Notice tone="success">The party is over. Everything you received is in your wallet.</Notice>
      )}

      <Card>
        <Stat label="Sprayed so far" size="xl" testID="party-total" value={formatNaira(totals.naira)} />
        <Text style={theme.body}>
          {formatUsdc(totals.amount)} USDC{dollars(totals.amount, rate.data)} · {totals.notes}{' '}
          {totals.notes === 1 ? 'note' : 'notes'}
        </Text>
        <Divider />
        <RateLine />
        {catchingUp ? (
          <Text style={theme.muted} testID="feed-catching-up">
            {`Reading notes from Solana… ${catchingUp.done} of ${catchingUp.total}`}
          </Text>
        ) : null}
        {feedError ? (
          <Notice tone="warn">
            {`Can’t reach Solana devnet. Retrying…${feedDetail(feedError) ? `\n${feedDetail(feedError)}` : ''}`}
          </Notice>
        ) : null}
      </Card>

      {summary ? <ThenAndNowCard summary={summary} /> : null}

      {session && notes.length === 0 ? (
        <Notice>Waiting for the first note. Each one shows up here and falls across the screen.</Notice>
      ) : null}

      {totals.sprayers.length > 0 && (
        <Card>
          <Eyebrow>Top sprayers</Eyebrow>
          {totals.sprayers.slice(0, 5).map((s, i) => (
            <View key={s.key} style={theme.row}>
              <View style={{ alignItems: 'center', flexDirection: 'row', flex: 1, gap: space.md }}>
                <View style={[rankStyle, i === 0 && { backgroundColor: colors.gold }]}>
                  {i === 0 ? (
                    <Icon color={colors.ink} name="crown" size={15} />
                  ) : (
                    <Text style={[theme.mono, { color: colors.text }]}>{i + 1}</Text>
                  )}
                </View>
                <Text numberOfLines={1} style={[theme.strong, { flex: 1 }]}>
                  {s.label}
                </Text>
              </View>
              <Text style={[theme.strong, { color: colors.gold }]}>{formatNaira(s.naira)}</Text>
            </View>
          ))}
        </Card>
      )}

      {notes.length > 0 && (
        <Card>
          <Eyebrow>Latest notes</Eyebrow>
          {notes
            .slice(-6)
            .reverse()
            .map((n) => (
              <Pressable
                accessibilityHint="Opens the transfer in Solana Explorer"
                accessibilityRole="link"
                key={n.signature}
                onPress={() =>
                  void Linking.openURL(`https://explorer.solana.com/tx/${n.signature}${AppConfig.explorerSuffix}`)
                }
                style={({ pressed }) => [theme.row, pressed && { opacity: 0.7 }]}
              >
                <View style={{ alignItems: 'center', flexDirection: 'row', flex: 1, gap: space.md }}>
                  <View style={[noteChip, { backgroundColor: noteColor(n.nairaValue) }]} />
                  <Text numberOfLines={1} style={[theme.body, { flex: 1 }]}>
                    <Text style={theme.strong}>{formatNaira(n.nairaValue)}</Text> from {n.name ?? 'a guest'}
                  </Text>
                </View>
                <Text style={theme.link}>view</Text>
              </Pressable>
            ))}
        </Card>
      )}
    </Screen>
  )
}

/** Then and now: naira at the moment each note landed, against the same USDC at today's rate. */
function ThenAndNowCard({ summary }: { summary: NonNullable<ReturnType<typeof thenAndNow>> }) {
  const history = useRateHistory()
  const up = summary.change >= 0
  const moved = summary.rateHigh > summary.rateLow
  return (
    <Card>
      <Eyebrow>Then and now</Eyebrow>
      <View style={theme.row}>
        <Stat label="When it was sprayed" size="md" value={formatNaira(summary.nairaThen)} />
        <Stat align="right" label="Worth now" size="md" testID="worth-now" value={formatNaira(summary.nairaNow)} />
      </View>
      <Text style={theme.body}>
        {summary.change === 0
          ? 'The naira hasn’t moved since your notes landed.'
          : `${up ? 'Up' : 'Down'} ${formatNaira(Math.abs(summary.change))} in naira since your notes landed: USDC keeps its dollar value while the naira moves.`}
      </Text>
      <Text style={theme.muted}>
        {moved
          ? `Tonight’s notes were priced between ${formatNaira(summary.rateLow)} and ${formatNaira(summary.rateHigh)} per USDC; it is ${formatNaira(summary.rateNow)} now.`
          : `Tonight’s notes were priced at ${formatNaira(summary.rateLow)} per USDC; it is ${formatNaira(summary.rateNow)} now.`}
      </Text>
      {history.data ? (
        <>
          <Divider />
          <Eyebrow color={colors.muted}>{`The last 24 hours · ${describeNairaMove(history.data.changePct)}`}</Eyebrow>
          <RateChart history={history.data} />
        </>
      ) : null}
      <RateLine />
    </Card>
  )
}

/** A short line under the retry notice saying what actually went wrong, so a stuck feed can be told apart. */
function feedDetail(error: unknown): string {
  let e: unknown = error
  for (let i = 0; i < 3 && e instanceof Error && e.cause; i++) e = e.cause
  const text = e instanceof Error ? e.message : typeof e === 'string' ? e : ''
  return text.slice(0, 140)
}

/** " (about $12.40)": the USDC at CoinGecko's dollar price for it, when the rate service sent one. */
function dollars(amount: bigint, rate: Rate | undefined): string {
  if (!rate?.usdPerUsdc || amount <= 0n) return ''
  return ` (about $${((Number(amount) / 1e6) * rate.usdPerUsdc).toFixed(2)})`
}

/** What the celebrant sends on WhatsApp and the like. Guests paste the whole message into Owambe. */
export function shareMessage(name: string | undefined, code: string): string {
  return [
    `Spray me${name ? ` at ${name}` : ''} on Owambe! Open Owambe, tap “I’m a guest: spray”, and paste this whole message into the party code box:`,
    code,
  ].join('\n')
}

function Steps() {
  const steps = [
    'Show guests your party code.',
    'They fill a pouch once, then flick their phone to spray.',
    'Each note lands in your wallet as USDC, priced in naira.',
  ]
  return (
    <Card>
      <Eyebrow>How it works</Eyebrow>
      {steps.map((step, i) => (
        <View key={step} style={{ alignItems: 'flex-start', flexDirection: 'row', gap: space.md }}>
          <View style={[rankStyle, { backgroundColor: colors.goldSoft }]}>
            <Text style={[theme.mono, { color: colors.gold }]}>{i + 1}</Text>
          </View>
          <Text style={[theme.body, { flex: 1 }]}>{step}</Text>
        </View>
      ))}
    </Card>
  )
}

const rankStyle: ViewStyle = {
  alignItems: 'center',
  backgroundColor: colors.surfaceHigh,
  borderRadius: radius.pill,
  height: 28,
  justifyContent: 'center',
  width: 28,
}

const noteChip: ViewStyle = {
  borderColor: 'rgba(255,248,231,0.35)',
  borderRadius: 3,
  borderWidth: 1,
  height: 16,
  width: 28,
}

/** "13 Dec, 09:42" in the phone's own time zone. */
function shortDate(sec: number): string {
  const d = new Date(sec * 1000)
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getDate()} ${months[d.getMonth()]}, ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
