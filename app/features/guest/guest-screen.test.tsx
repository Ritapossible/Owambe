import { act, fireEvent, waitFor } from '@testing-library/react-native'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getBase64Decoder } from '@solana/kit'
import { AccountState, getTokenEncoder, TOKEN_PROGRAM_ADDRESS } from '@solana-program/token'
import { SYSTEM_PROGRAM_ADDRESS } from '@solana-program/system'
import {
  DEVNET_USDC_MINT,
  encodePartyCode,
  nairaToUsdcBaseUnits,
  parseNoteMemo,
  parsePartyCode,
  SPL_MEMO_PROGRAM_ADDRESS,
} from '@owambe/core'
import { newPhoneSecret, phoneSignerFromSecret } from '@/features/guest/phone-key'
import { AppConfig } from '@/constants/app-config'
import { GuestScreen } from '@/features/guest/guest-screen'
import { secureStoreData } from '@/test/native-mocks'
import { createSeekerWalletMock, renderWithProviders, TEST_ADDRESS } from '@/test/test-utils'

const wallet = vi.hoisted(() => ({ current: null as ReturnType<typeof createSeekerWalletMock> | null }))
vi.mock('@/components/seeker-wallet-provider', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/seeker-wallet-provider')>()),
  useSeekerWallet: () => wallet.current,
}))

const CELEBRANT = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM'
const RATE = 1450
const PARTY = encodePartyCode({ to: CELEBRANT as never, partyId: 'Ab3dEf7h', name: 'Tolu' })

function guestSession() {
  const raw = secureStoreData.get('owambe.guest.v1')
  return raw ? JSON.parse(raw) : null
}

function chainMock() {
  const w = createSeekerWalletMock()
  const sent: string[] = []
  Object.assign(w.client.rpc, {
    getTokenAccountBalance: vi.fn(() => ({ send: async () => ({ value: { amount: '100000000' } }) })),
    getSignatureStatuses: vi.fn((sigs: string[]) => ({
      send: async () => ({ value: sigs.map(() => ({ confirmationStatus: 'confirmed', err: null })) }),
    })),
    // The guest's wallet holds 1 devnet SOL; a pouch key holds its 0.002 SOL fee fund.
    getBalance: vi.fn((who: string) => ({
      send: async () => ({ value: who === TEST_ADDRESS ? 1_000_000_000n : 2_000_000n }),
    })),
    getLatestBlockhash: vi.fn(() => ({
      send: async () => ({
        value: { blockhash: 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG', lastValidBlockHeight: 100n },
      }),
    })),
    // The guest's USDC account, with the pouch key from secure storage as its delegate.
    getAccountInfo: vi.fn(() => ({
      send: async () => {
        const data = getTokenEncoder().encode({
          mint: DEVNET_USDC_MINT,
          owner: TEST_ADDRESS,
          amount: 100_000_000n,
          delegate: guestSession()?.phoneKey ?? null,
          state: AccountState.Initialized,
          isNative: null,
          delegatedAmount: nairaToUsdcBaseUnits(10_000, RATE),
          closeAuthority: null,
        })
        return { value: { data: [getBase64Decoder().decode(data), 'base64'] } }
      },
    })),
    sendTransaction: vi.fn((wire: string) => ({ send: async () => void sent.push(wire) })),
  })
  return Object.assign(w, { sent })
}

describe('GuestScreen', () => {
  beforeEach(() => {
    secureStoreData.clear()
    AppConfig.rateUrl = 'https://rate.test/api/rate'
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          ngnPerUsdc: RATE,
          updatedAt: 1,
          fetchedAt: 1,
          ageMs: 1_000,
          stale: false,
          attribution: 'Data by CoinGecko',
        }),
      ),
    )
  })
  afterEach(() => vi.unstubAllGlobals())

  it(
    'joins with a pasted code, fills the pouch in one approval, then sprays a note without the wallet',
    { timeout: 30_000 },
    async () => {
      const w = (wallet.current = chainMock())
      const screen = await renderWithProviders(<GuestScreen />)

      await fireEvent.changeText(await screen.findByLabelText('Party code'), PARTY)
      await fireEvent.press(screen.getByRole('button', { name: 'Join with this code' }))
      expect(await screen.findByText('Spray Tolu')).toBeTruthy()

      await fireEvent.changeText(screen.getByLabelText('Your name on the notes'), 'Ada')
      await screen.findByText(/is 6\.89 USDC right now/)
      // The button turns on once the wallet's USDC account has been read.
      await screen.findByText(/Your wallet has/)
      await act(async () => {
        await fireEvent.press(screen.getByTestId('arm-pouch'))
      })

      // One wallet approval: create the celebrant's account if needed, approve the cap, fund fees, memo.
      await waitFor(() => expect(w.sendTransactions).toHaveBeenCalledOnce(), { timeout: 10_000 })
      const [ixs] = w.sendTransactions.mock.calls[0]
      expect(ixs.map((ix: { programAddress: string }) => ix.programAddress)).toEqual([
        'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL',
        TOKEN_PROGRAM_ADDRESS,
        SYSTEM_PROGRAM_ADDRESS,
        SPL_MEMO_PROGRAM_ADDRESS,
      ])
      const session = guestSession()
      expect(session).toMatchObject({
        pouchNaira: 10_000,
        noteNaira: 1_000,
        sprayerName: 'Ada',
        guestWallet: TEST_ADDRESS,
      })
      expect(session.phoneSecret).toHaveLength(44)

      // Spray in tap mode: the pouch key signs, the wallet is not asked again.
      expect(await screen.findByText('Spraying Tolu', {}, { timeout: 10_000 })).toBeTruthy()
      await fireEvent(screen.getByTestId('tap-mode'), 'valueChange', true)
      await screen.findByText('₦10,000')
      await act(async () => {
        await fireEvent.press(screen.getByTestId('spray-button'))
      })
      await waitFor(() => expect(w.sent).toHaveLength(1), { timeout: 10_000 })
      expect(w.sendTransactions).toHaveBeenCalledOnce()
      const memo = parseNoteMemo(Buffer.from(w.sent[0]!, 'base64').toString('latin1'))
      expect(memo).toMatchObject({ partyId: 'Ab3dEf7h', noteNo: 1, naira: 1000, rate: RATE, name: 'Ada' })
      expect(guestSession().noteNo).toBe(1)
    },
  )

  it(
    'after the app is killed mid-party, reopens straight into the same pouch and numbers the next note after the last',
    { timeout: 30_000 },
    async () => {
      // A pouch saved before the crash: 7 notes already sent, no wallet connected after relaunch.
      const secret = newPhoneSecret()
      const signer = await phoneSignerFromSecret(secret)
      secureStoreData.set(
        'owambe.guest.v1',
        JSON.stringify({
          v: 1,
          party: parsePartyCode(PARTY),
          guestWallet: TEST_ADDRESS,
          phoneSecret: secret,
          phoneKey: signer.address,
          pouchNaira: 10_000,
          noteNaira: 1_000,
          sprayerName: 'Ada',
          noteNo: 7,
          createdAt: 1,
        }),
      )
      const w = chainMock()
      // Relaunched with no wallet connected: the saved pouch key is all it needs.
      Object.assign(w, { account: null })
      wallet.current = w
      const screen = await renderWithProviders(<GuestScreen />)

      expect(await screen.findByText('Spraying Tolu', {}, { timeout: 10_000 })).toBeTruthy()
      await fireEvent(screen.getByTestId('tap-mode'), 'valueChange', true)
      await screen.findByText('₦10,000')
      await act(async () => {
        await fireEvent.press(screen.getByTestId('spray-button'))
      })
      await waitFor(() => expect(w.sent).toHaveLength(1), { timeout: 10_000 })
      // The wallet isn't asked for anything: the saved pouch key signs on its own.
      expect(w.sendTransactions).not.toHaveBeenCalled()
      const memo = parseNoteMemo(Buffer.from(w.sent[0]!, 'base64').toString('latin1'))
      expect(memo).toMatchObject({ partyId: 'Ab3dEf7h', noteNo: 8, name: 'Ada' })
      expect(guestSession().noteNo).toBe(8)
    },
  )

  it('explains an ended wallet session while filling the pouch and offers Try again', { timeout: 20_000 }, async () => {
    const w = (wallet.current = chainMock())
    const ended = Object.assign(new Error('The wallet session ended'), {
      code: 'session-closed',
      name: 'SeekerConnectError',
    })
    w.sendTransactions.mockRejectedValueOnce(ended)
    // A brand-new pouch key holds no SOL until the wallet's transaction lands.
    w.client.rpc.getBalance.mockImplementation((who: string) => ({
      send: async () => ({ value: who === TEST_ADDRESS ? 1_000_000_000n : 0n }),
    }))
    const screen = await renderWithProviders(<GuestScreen />)
    await fireEvent.changeText(await screen.findByLabelText('Party code'), PARTY)
    await fireEvent.press(screen.getByRole('button', { name: 'Join with this code' }))
    await screen.findByText(/Your wallet has/)
    await act(async () => {
      await fireEvent.press(screen.getByTestId('arm-pouch'))
    })

    expect(await screen.findByText(/closed the connection before it finished/, {}, { timeout: 10_000 })).toBeTruthy()
    expect(screen.getByText('Try again')).toBeTruthy()
    // Nothing reached the chain, so no pouch key is kept.
    expect(guestSession()).toBeNull()

    await act(async () => {
      await fireEvent.press(screen.getByTestId('arm-pouch'))
    })
    await waitFor(() => expect(w.sendTransactions).toHaveBeenCalledTimes(2), { timeout: 10_000 })
    expect(await screen.findByText('Spraying Tolu', {}, { timeout: 10_000 })).toBeTruthy()
  })

  it(
    'keeps the sprayed total across a restart, sends what is left as the last note, then tops up the same pouch',
    { timeout: 30_000 },
    async () => {
      const secret = newPhoneSecret()
      const signer = await phoneSignerFromSecret(secret)
      secureStoreData.set(
        'owambe.guest.v1',
        JSON.stringify({
          v: 1,
          party: parsePartyCode(PARTY),
          guestWallet: TEST_ADDRESS,
          phoneSecret: secret,
          phoneKey: signer.address,
          pouchNaira: 10_000,
          noteNaira: 1_000,
          sprayerName: 'Ada',
          noteNo: 9,
          sprayedNaira: 9_000,
          createdAt: 1,
        }),
      )
      const w = (wallet.current = chainMock())
      // The rate moved a hair since the pouch was filled: 29 base units short of a full ₦1,000 note.
      const left = nairaToUsdcBaseUnits(1_000, RATE) - 29n
      Object.assign(w.client.rpc, {
        getAccountInfo: vi.fn(() => ({
          send: async () => {
            const data = getTokenEncoder().encode({
              mint: DEVNET_USDC_MINT,
              owner: TEST_ADDRESS,
              amount: 100_000_000n,
              delegate: signer.address,
              state: AccountState.Initialized,
              isNative: null,
              delegatedAmount: left,
              closeAuthority: null,
            })
            return { value: { data: [getBase64Decoder().decode(data), 'base64'] } }
          },
        })),
      })
      const screen = await renderWithProviders(<GuestScreen />)
      expect(await screen.findByText('₦9,000', {}, { timeout: 10_000 })).toBeTruthy()

      await fireEvent(screen.getByTestId('tap-mode'), 'valueChange', true)
      // The pouch has been read once "Left in pouch" shows ₦1,000 beside the ₦1,000 note face.
      await waitFor(() => expect(screen.getAllByText('₦1,000').length).toBeGreaterThanOrEqual(2), { timeout: 10_000 })
      await act(async () => {
        await fireEvent.press(screen.getByTestId('spray-button'))
      })
      await waitFor(() => expect(w.sent).toHaveLength(1), { timeout: 10_000 })
      const memo = parseNoteMemo(Buffer.from(w.sent[0]!, 'base64').toString('latin1'))
      expect(memo).toMatchObject({ noteNo: 10, naira: 1000 })
      await waitFor(() => expect(guestSession().sprayedNaira).toBe(10_000), { timeout: 10_000 })

      // Top up: one wallet approval for the same pouch key. It still has fee SOL, so none is sent.
      await act(async () => {
        await fireEvent.press(screen.getByTestId('top-up'))
      })
      await act(async () => {
        await fireEvent.press(await screen.findByTestId('top-up-confirm'))
      })
      await waitFor(() => expect(w.sendTransactions).toHaveBeenCalledOnce(), { timeout: 10_000 })
      const [ixs] = w.sendTransactions.mock.calls[0]
      expect(ixs.map((ix: { programAddress: string }) => ix.programAddress)).toEqual([
        TOKEN_PROGRAM_ADDRESS,
        SPL_MEMO_PROGRAM_ADDRESS,
      ])
      await waitFor(() => expect(guestSession().pouchNaira).toBeGreaterThan(10_000), { timeout: 10_000 })
      expect(guestSession().phoneKey).toBe(signer.address)
    },
  )

  it('asks for devnet SOL before opening the wallet when the guest has too little for fees', async () => {
    const w = (wallet.current = chainMock())
    w.client.rpc.getBalance.mockImplementation(() => ({ send: async () => ({ value: 1_000_000n }) }))
    const screen = await renderWithProviders(<GuestScreen />)
    await fireEvent.changeText(await screen.findByLabelText('Party code'), PARTY)
    await fireEvent.press(screen.getByRole('button', { name: 'Join with this code' }))
    const notice = await screen.findByTestId('needs-sol')
    expect(JSON.stringify(notice.props.children)).toMatch(/faucet\.solana\.com/)
    await act(async () => {
      await fireEvent.press(screen.getByTestId('arm-pouch'))
    })
    expect(w.sendTransactions).not.toHaveBeenCalled()
  })

  it('will not fill the pouch with a naira rate older than five minutes', async () => {
    const w = (wallet.current = chainMock())
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          ngnPerUsdc: RATE,
          updatedAt: 1,
          fetchedAt: 1,
          ageMs: 6 * 60_000,
          stale: true,
          attribution: 'x',
        }),
      ),
    )
    const screen = await renderWithProviders(<GuestScreen />)
    await fireEvent.changeText(await screen.findByLabelText('Party code'), PARTY)
    await fireEvent.press(screen.getByRole('button', { name: 'Join with this code' }))
    expect(await screen.findByText('Waiting for a fresh naira rate…')).toBeTruthy()
    await act(async () => {
      await fireEvent.press(screen.getByTestId('arm-pouch'))
    })
    expect(w.sendTransactions).not.toHaveBeenCalled()
    expect(guestSession()).toBeNull()
  })

  it('will not fill the pouch while USDC is off its $1 peg on CoinGecko', async () => {
    const w = (wallet.current = chainMock())
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ ngnPerUsdc: RATE, usdPerUsdc: 0.96, updatedAt: 1, fetchedAt: 1, ageMs: 1_000, stale: false }),
      ),
    )
    const screen = await renderWithProviders(<GuestScreen />)
    await fireEvent.changeText(await screen.findByLabelText('Party code'), PARTY)
    await fireEvent.press(screen.getByRole('button', { name: 'Join with this code' }))
    expect(await screen.findByTestId('usdc-off-peg')).toBeTruthy()
    await act(async () => {
      await fireEvent.press(screen.getByTestId('arm-pouch'))
    })
    expect(w.sendTransactions).not.toHaveBeenCalled()
    expect(guestSession()).toBeNull()
  })

  it('shows the pouch in the guest’s own currency when they pick one', async () => {
    wallet.current = chainMock()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          ngnPerUsdc: 1400,
          usdPerUsdc: 1,
          perUsdc: { usd: 1, gbp: 0.8 },
          updatedAt: 1,
          fetchedAt: 1,
          ageMs: 1_000,
          stale: false,
        }),
      ),
    )
    const screen = await renderWithProviders(<GuestScreen />)
    await fireEvent.changeText(await screen.findByLabelText('Party code'), PARTY)
    await fireEvent.press(screen.getByRole('button', { name: 'Join with this code' }))
    await screen.findByText('Spray Tolu')
    expect(screen.queryByTestId('home-value')).toBeNull()
    await act(async () => {
      await fireEvent.press(screen.getByRole('radio', { name: 'GBP' }))
    })
    // ₦10,000 pouch ÷ 1400 × 0.8 = £5.71; ₦1,000 note = £0.57
    expect((await screen.findByTestId('home-value')).props.children.join('')).toContain('£5.71')
  })

  it('says when filling the pouch replaces an approval the wallet already gives', async () => {
    const w = (wallet.current = chainMock())
    Object.assign(w.client.rpc, {
      getAccountInfo: vi.fn(() => ({
        send: async () => {
          const data = getTokenEncoder().encode({
            mint: DEVNET_USDC_MINT,
            owner: TEST_ADDRESS,
            amount: 100_000_000n,
            delegate: CELEBRANT as never,
            state: AccountState.Initialized,
            isNative: null,
            delegatedAmount: 5_000_000n,
            closeAuthority: null,
          })
          return { value: { data: [getBase64Decoder().decode(data), 'base64'] } }
        },
      })),
    })
    const screen = await renderWithProviders(<GuestScreen />)
    await fireEvent.changeText(await screen.findByLabelText('Party code'), PARTY)
    await fireEvent.press(screen.getByRole('button', { name: 'Join with this code' }))
    expect(
      await screen.findByText(/already lets 9WzD\.\.AWWM spend 5 USDC\. Filling this pouch replaces that approval\./),
    ).toBeTruthy()
  })

  it('refuses to spray your own party', async () => {
    wallet.current = chainMock()
    const screen = await renderWithProviders(<GuestScreen />)
    const own = encodePartyCode({ to: TEST_ADDRESS, partyId: 'Ab3dEf7h' })
    await fireEvent.changeText(await screen.findByLabelText('Party code'), own)
    await fireEvent.press(screen.getByRole('button', { name: 'Join with this code' }))
    expect(await screen.findByText(/your own party code/)).toBeTruthy()
  })

  it('says so when the code is not an Owambe code', async () => {
    wallet.current = chainMock()
    const screen = await renderWithProviders(<GuestScreen />)
    await fireEvent.changeText(await screen.findByLabelText('Party code'), 'https://example.com')
    await fireEvent.press(screen.getByRole('button', { name: 'Join with this code' }))
    expect(await screen.findByText('That isn’t an Owambe party code.')).toBeTruthy()
  })
})
