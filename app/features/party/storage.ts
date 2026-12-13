import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'
import { PartyCode } from '@owambe/core'

/**
 * A guest's pouch. Holds the pouch key's private bytes, so it lives in SecureStore (Android
 * Keystore-backed) and nowhere else: not in logs, not in AsyncStorage, never sent anywhere.
 * It is written BEFORE the arming transaction is signed, so a crash after signing can't lose the
 * key that holds the fee SOL.
 */
export type GuestSession = {
  v: 1
  party: PartyCode
  guestWallet: string
  /** base64 of the 32 private-key bytes */
  phoneSecret: string
  phoneKey: string
  pouchNaira: number
  noteNaira: number
  sprayerName?: string
  /** last note number used; the next note is noteNo + 1 */
  noteNo: number
  armSignature?: string
  /** Naira of the notes seen landing so far, kept so the total survives the app closing. */
  sprayedNaira?: number
  createdAt: number
}

export type HostSession = {
  v: 1
  partyId: string
  name?: string
  wallet: string
  startedAt: number
}

const GUEST_KEY = 'owambe.guest.v1'
const HOST_KEY = 'owambe.host.v1'

export async function loadGuestSession(): Promise<GuestSession | null> {
  const raw = await SecureStore.getItemAsync(GUEST_KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as GuestSession
    return parsed?.v === 1 && parsed.phoneSecret ? parsed : null
  } catch {
    return null
  }
}

export async function saveGuestSession(session: GuestSession): Promise<void> {
  await SecureStore.setItemAsync(GUEST_KEY, JSON.stringify(session))
}

/** Forget the pouch key. Only call after its SOL has been swept back. */
export async function deleteGuestSession(): Promise<void> {
  await SecureStore.deleteItemAsync(GUEST_KEY)
}

export async function loadHostSession(): Promise<HostSession | null> {
  const raw = await AsyncStorage.getItem(HOST_KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as HostSession
    return parsed?.v === 1 ? parsed : null
  } catch {
    return null
  }
}

export async function saveHostSession(session: HostSession): Promise<void> {
  await AsyncStorage.setItem(HOST_KEY, JSON.stringify(session))
}

export async function deleteHostSession(): Promise<void> {
  await AsyncStorage.removeItem(HOST_KEY)
}
