import { Share } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { act, fireEvent, waitFor } from '@testing-library/react-native'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { encodeNoteMemo, findUsdcAccount, nairaToUsdcBaseUnits, parsePartyCode } from '@owambe/core'
import { AppConfig } from '@/constants/app-config'
import { HostScreen } from '@/features/host/host-screen'
import { createSeekerWalletMock, renderWithProviders, TEST_ADDRESS } from '@/test/test-utils'
import { qrCode, secureStoreData } from '@/test/native-mocks'

const wallet = vi.hoisted(() => ({ current: null as ReturnType<typeof createSeekerWalletMock> | null }))

vi.mock('@/components/seeker-wallet-provider', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/seeker-wallet-provider')>()),
  useSeekerWallet: () => wallet.current,
}))

function withPartyRpc(w: ReturnType<typeof createSeekerWalletMock>) {
  Object.assign(w.client.rpc, {
    getSignatureStatuses: vi.fn(() => ({
      send: async () => ({ value: [{ confirmationStatus: 'confirmed', err: null }] }),
    })),
    getSignaturesForAddress: vi.fn(() => ({ send: async () => [] })),
    getTransaction: vi.fn(() => ({ send: async () => null })),
  })
  return w
}

describe('HostScreen', () => {
  beforeEach(async () => {
    secureStoreData.clear()
    await AsyncStorage.clear()
    wallet.current = withPartyRpc(createSeekerWalletMock())
    // The celebrant screen reads the rate too; keep it off the network.
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ ngnPerUsdc: 1450, updatedAt: 1, fetchedAt: 1, ageMs: 0, stale: false, attribution: 'x' }),
      ),
    )
  })
  afterEach(() => vi.unstubAllGlobals())

  it('starts a party with no wallet approval and shows a party code for this wallet', async () => {
    const screen = await renderWithProviders(<HostScreen />)
    await fireEvent.changeText(await screen.findByLabelText('Name to show guests'), 'Tolu at 30')
    await act(async () => {
      await fireEvent.press(screen.getByTestId('start-party'))
    })

    expect(await screen.findByTestId('party-total', {}, { timeout: 5_000 })).toBeTruthy()
    const code = parsePartyCode(qrCode.value)
    expect(code).toMatchObject({ to: TEST_ADDRESS, name: 'Tolu at 30' })
    expect(code!.partyId).toMatch(/^[1-9A-HJ-NP-Za-km-z]{8}$/)
    // The guest's pouch opens the celebrant's USDC account, so starting never opens the wallet.
    expect(wallet.current!.sendTransactions).not.toHaveBeenCalled()
  })

  it('shares a message that a guest can paste whole to join', async () => {
    const share = vi.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined })
    const screen = await renderWithProviders(<HostScreen />)
    await fireEvent.changeText(await screen.findByLabelText('Name to show guests'), 'Tolu at 30')
    await act(async () => {
      await fireEvent.press(screen.getByTestId('start-party'))
    })
    await act(async () => {
      await fireEvent.press(await screen.findByTestId('share-code', {}, { timeout: 5_000 }))
    })
    const { message } = share.mock.calls[0]![0] as { message: string }
    expect(message).toMatch(/^Spray me at Tolu at 30 on Owambe!/)
    expect(parsePartyCode(message)).toMatchObject({ to: TEST_ADDRESS, name: 'Tolu at 30' })
  })

  it('asks to connect before starting when no wallet is connected', async () => {
    wallet.current = withPartyRpc(createSeekerWalletMock({ account: null }))
    const screen = await renderWithProviders(<HostScreen />)
    expect(await screen.findByTestId('connect-with-seeker')).toBeTruthy()
    expect(screen.queryByTestId('start-party')).toBeNull()
  })

  it('finds a party lost to a reinstall in the memos on chain and reopens it', async () => {
    Object.assign(wallet.current!.client.rpc, {
      getSignaturesForAddress: vi.fn(() => ({
        send: async () => [
          { signature: 's2', memo: '[21] owambe:1:n:2kbb4pju:9:1000:1376.24', blockTime: 1797151600n, err: null },
          { signature: 's1', memo: '[21] owambe:1:arm:2kbb4pju', blockTime: 1797151377n, err: null },
        ],
      })),
    })
    const screen = await renderWithProviders(<HostScreen />)
    await fireEvent.changeText(await screen.findByLabelText('Name to show guests'), 'Rita Birthday')
    await act(async () => {
      await fireEvent.press(await screen.findByTestId('reopen-2kbb4pju', {}, { timeout: 5_000 }))
    })
    expect(await screen.findByTestId('party-total', {}, { timeout: 5_000 })).toBeTruthy()
    expect(parsePartyCode(qrCode.value)).toMatchObject({ to: TEST_ADDRESS, partyId: '2kbb4pju', name: 'Rita Birthday' })
    const saved = JSON.parse((await AsyncStorage.getItem('owambe.host.v1'))!)
    expect(saved).toMatchObject({ partyId: '2kbb4pju', startedAt: (1797151377 - 60) * 1000 })
    expect(wallet.current!.sendTransactions).not.toHaveBeenCalled()
  })

  it('after the app is killed mid-party, reopens the same party without asking the wallet again', async () => {
    await AsyncStorage.setItem(
      'owambe.host.v1',
      JSON.stringify({ v: 1, partyId: 'Ab3dEf7h', name: 'Tolu at 30', wallet: TEST_ADDRESS, startedAt: 1 }),
    )
    const screen = await renderWithProviders(<HostScreen />)
    expect(await screen.findByTestId('party-total', {}, { timeout: 5_000 })).toBeTruthy()
    expect(parsePartyCode(qrCode.value)).toMatchObject({ to: TEST_ADDRESS, partyId: 'Ab3dEf7h', name: 'Tolu at 30' })
    expect(wallet.current!.sendTransactions).not.toHaveBeenCalled()
    // The total is rebuilt by reading the celebrant's account history from the chain.
    await waitFor(() =>
      expect((wallet.current!.client.rpc as Record<string, unknown>).getSignaturesForAddress).toHaveBeenCalled(),
    )
  })

  it('shows what the notes were worth in naira when sprayed and what they are worth at today’s rate', async () => {
    const ata = await findUsdcAccount(TEST_ADDRESS, AppConfig.usdcMint)
    const memo = encodeNoteMemo({ partyId: 'Ab3dEf7h', noteNo: 1, naira: 1000, rate: 1400, name: 'Ada' })
    const sent = nairaToUsdcBaseUnits(1000, 1400)
    Object.assign(wallet.current!.client.rpc, {
      getSignaturesForAddress: vi.fn(() => ({ send: async () => [{ signature: 'sig1', blockTime: null, err: null }] })),
      getTransaction: vi.fn(() => ({
        send: async () => ({
          blockTime: null,
          meta: {
            err: null,
            logMessages: [`Program log: Memo (len 40): "${memo}"`],
            preTokenBalances: [
              { accountIndex: 1, mint: AppConfig.usdcMint, owner: 'Guest', uiTokenAmount: { amount: '5000000' } },
              { accountIndex: 2, mint: AppConfig.usdcMint, owner: TEST_ADDRESS, uiTokenAmount: { amount: '0' } },
            ],
            postTokenBalances: [
              {
                accountIndex: 1,
                mint: AppConfig.usdcMint,
                owner: 'Guest',
                uiTokenAmount: { amount: String(5_000_000n - sent) },
              },
              {
                accountIndex: 2,
                mint: AppConfig.usdcMint,
                owner: TEST_ADDRESS,
                uiTokenAmount: { amount: String(sent) },
              },
            ],
          },
          transaction: { message: { accountKeys: ['phoneKey', 'guestAta', ata] }, signatures: ['sig1'] },
        }),
      })),
    })
    await AsyncStorage.setItem(
      'owambe.host.v1',
      JSON.stringify({ v: 1, partyId: 'Ab3dEf7h', name: 'Tolu at 30', wallet: TEST_ADDRESS, startedAt: 1 }),
    )
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.endsWith('/api/history')
          ? Response.json({
              points: [
                [1, 1420],
                [2, 1440],
                [3, 1450],
              ],
            })
          : Response.json({ ngnPerUsdc: 1450, usdPerUsdc: 1, updatedAt: 1, fetchedAt: 1, ageMs: 0, stale: false }),
      ),
    )
    const screen = await renderWithProviders(<HostScreen />)
    // Sprayed at 1,400 per USDC; the celebrant's live rate (from the mocked rate service) is 1,450.
    expect(await screen.findByText('Then and now', {}, { timeout: 8_000 })).toBeTruthy()
    expect(screen.getByText(/Up ₦3\d in naira since your notes landed/)).toBeTruthy()
    expect(screen.getByText(/priced at ₦1,400 per USDC; it is ₦1,450 now/)).toBeTruthy()
    // The total in dollars, at CoinGecko's price for USDC, and the naira's last 24 hours as a chart.
    expect(screen.getByText(/\(about \$0\.71\)/)).toBeTruthy()
    expect(await screen.findByTestId('rate-chart')).toBeTruthy()
    expect(screen.getByText(/The last 24 hours · naira weaker 2\.1% over 24h/)).toBeTruthy()
  })
})
