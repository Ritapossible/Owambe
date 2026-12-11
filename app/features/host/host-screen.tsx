import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Linking, ScrollView, Text, TextInput, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import QRCode from 'react-native-qrcode-svg'
import { Address, createNoopSigner } from '@solana/kit'
import {
  encodePartyCode,
  findUsdcAccount,
  formatNaira,
  formatUsdc,
  newPartyId,
  partySetupInstructions,
} from '@owambe/core'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Button, ErrorText } from '@/components/owambe-ui'
import { AccountFeatureConnect } from '@/features/account/account-feature-connect'
import { RateLine } from '@/features/rate/rate-line'
import { deleteHostSession, HostSession, loadHostSession, saveHostSession } from '@/features/party/storage'
import { sendAndConfirmWithWallet } from '@/features/guest/pouch-actions'
import { AppConfig } from '@/constants/app-config'
import { colors, theme } from '@/constants/app-styles'
import { useRate } from '@/features/rate/use-rate'
import { FallingNotes } from './falling-notes'
import { usePartyFeed } from './use-party-feed'

export function HostScreen() {
  const { account, client, sendTransactions } = useSeekerWallet()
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
  } = usePartyFeed({
    celebrantAta: party ? celebrantAta : undefined,
    partyId: party?.partyId,
    startedAt: party?.startedAt,
    referenceRate: rate.data?.ngnPerUsdc,
  })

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
      const partyId = newPartyId()
      const ata = await findUsdcAccount(account.address, AppConfig.usdcMint)
      await sendAndConfirmWithWallet(
        client.rpc,
        sendTransactions,
        partySetupInstructions({
          celebrant: createNoopSigner(account.address),
          celebrantAta: ata,
          mint: AppConfig.usdcMint,
          partyId,
        }),
      )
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

  if (session === undefined) return null

  if (!party) {
    return (
      <ScrollView contentContainerStyle={theme.scroll} style={theme.screen}>
        <Text style={theme.title}>Start your party</Text>
        <Text style={theme.body}>
          You’ll get a party code for guests to scan. Every note they spray lands in your wallet as USDC, and you see
          the total here as it grows.
        </Text>
        {account ? (
          <>
            <TextInput
              accessibilityLabel="Name to show guests"
              autoCapitalize="words"
              maxLength={24}
              onChangeText={setName}
              placeholder="Name to show guests, e.g. Tolu at 30"
              style={theme.input}
              value={name}
            />
            <Button busy={busy} kind="gold" onPress={() => void start()} title="Start the party" testID="start-party" />
            <Text style={theme.muted}>One wallet approval. It makes sure your wallet can receive USDC.</Text>
          </>
        ) : (
          <AccountFeatureConnect />
        )}
        <ErrorText error={error} />
      </ScrollView>
    )
  }

  return (
    <View style={theme.screen}>
      <ScrollView contentContainerStyle={theme.scroll}>
        <Text style={theme.title}>{party.name ?? 'Your party'}</Text>
        {session ? (
          <View style={[theme.card, { alignItems: 'center' }]}>
            <QRCode backgroundColor="#ffffff" color={colors.purple} size={240} value={code} />
            <Text style={theme.muted}>Guests scan this in Owambe to spray you.</Text>
          </View>
        ) : (
          <Text style={theme.body}>The party is over. Here’s what you received.</Text>
        )}

        <View style={theme.card}>
          <Text style={theme.muted}>Sprayed so far</Text>
          <Text style={theme.bigNumber} testID="party-total">
            {formatNaira(totals.naira)}
          </Text>
          <Text style={theme.body}>
            {formatUsdc(totals.amount)} USDC · {totals.notes} {totals.notes === 1 ? 'note' : 'notes'}
          </Text>
          <RateLine />
          <ErrorText error={feedError ? new Error('Can’t reach the network. Retrying…') : null} />
        </View>

        {totals.sprayers.length > 0 && (
          <View style={theme.card}>
            <Text style={theme.muted}>Top sprayers</Text>
            {totals.sprayers.slice(0, 5).map((s) => (
              <View key={s.key} style={theme.row}>
                <Text style={theme.body}>{s.label}</Text>
                <Text style={theme.body}>{formatNaira(s.naira)}</Text>
              </View>
            ))}
          </View>
        )}

        {notes.length > 0 && (
          <View style={theme.card}>
            <Text style={theme.muted}>Latest notes</Text>
            {notes
              .slice(-6)
              .reverse()
              .map((n) => (
                <Text
                  key={n.signature}
                  onPress={() =>
                    void Linking.openURL(`https://explorer.solana.com/tx/${n.signature}${AppConfig.explorerSuffix}`)
                  }
                  style={theme.body}
                >
                  {formatNaira(n.nairaValue)} from {n.name ?? 'a guest'} <Text style={theme.link}>view</Text>
                </Text>
              ))}
          </View>
        )}

        {session ? (
          <Button kind="quiet" onPress={end} title="End the party" />
        ) : (
          <Button kind="gold" onPress={() => setEnded(null)} title="Start a new party" />
        )}
      </ScrollView>
      <FallingNotes enabled={!!session} notes={notes} />
    </View>
  )
}
