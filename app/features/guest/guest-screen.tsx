import { useEffect, useState } from 'react'
import { ScrollView } from 'react-native'
import { PartyCode } from '@owambe/core'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { AccountFeatureConnect } from '@/features/account/account-feature-connect'
import { GuestSession, loadGuestSession } from '@/features/party/storage'
import { theme } from '@/constants/app-styles'
import { PartyScanner } from './party-scanner'
import { ArmForm } from './arm-form'
import { SprayView } from './spray-view'
import { DoneView } from './done-view'

type Done = { party: PartyCode; guestWallet: string; sweepSignature: string | null }

/** Guest flow: scan → arm the pouch → spray → end. A saved pouch picks up where it left off. */
export function GuestScreen() {
  const { account } = useSeekerWallet()
  const [session, setSession] = useState<GuestSession | null | undefined>(undefined)
  const [party, setParty] = useState<PartyCode | null>(null)
  const [done, setDone] = useState<Done | null>(null)

  useEffect(() => {
    void loadGuestSession().then(setSession)
  }, [])

  if (session === undefined) return null

  if (session) {
    return (
      <SprayView
        onEnded={(sweepSignature) => {
          setDone({ party: session.party, guestWallet: session.guestWallet, sweepSignature })
          setSession(null)
          setParty(null)
        }}
        session={session}
      />
    )
  }

  if (done) return <DoneView {...done} onAgain={() => setDone(null)} />

  if (!account) {
    return (
      <ScrollView contentContainerStyle={theme.scroll} style={theme.screen}>
        <AccountFeatureConnect />
      </ScrollView>
    )
  }

  if (!party) {
    return (
      <ScrollView style={theme.screen}>
        <PartyScanner onCode={setParty} />
      </ScrollView>
    )
  }

  return <ArmForm onArmed={setSession} onCancel={() => setParty(null)} party={party} />
}
