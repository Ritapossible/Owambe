import AsyncStorage from '@react-native-async-storage/async-storage'
import { act, fireEvent, waitFor } from '@testing-library/react-native'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parsePartyCode } from '@owambe/core'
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

  it('starts a party with one wallet approval and shows a party code for this wallet', async () => {
    const screen = await renderWithProviders(<HostScreen />)
    await fireEvent.changeText(await screen.findByLabelText('Name to show guests'), 'Tolu at 30')
    await act(async () => {
      await fireEvent.press(screen.getByTestId('start-party'))
    })

    // The press awaits the account lookup first; on a busy test machine that can outlast act().
    await waitFor(() => expect(wallet.current!.sendTransactions).toHaveBeenCalledOnce(), { timeout: 5_000 })
    const [instructions] = wallet.current!.sendTransactions.mock.calls[0]
    const memo = new TextDecoder().decode(instructions.at(-1)!.data)
    expect(memo).toMatch(/^owambe:1:party:[1-9A-HJ-NP-Za-km-z]{8}$/)

    expect(await screen.findByTestId('party-total')).toBeTruthy()
    const code = parsePartyCode(qrCode.value)
    expect(code).toMatchObject({ to: TEST_ADDRESS, name: 'Tolu at 30' })
    expect(memo.endsWith(code!.partyId)).toBe(true)
  })

  it('asks to connect before starting when no wallet is connected', async () => {
    wallet.current = withPartyRpc(createSeekerWalletMock({ account: null }))
    const screen = await renderWithProviders(<HostScreen />)
    expect(await screen.findByTestId('connect-with-seeker')).toBeTruthy()
    expect(screen.queryByTestId('start-party')).toBeNull()
  })

  it('explains an ended wallet session and offers Try again, which starts the party', async () => {
    const ended = Object.assign(new Error('The wallet session ended'), {
      code: 'session-closed',
      name: 'SeekerConnectError',
    })
    wallet.current!.sendTransactions.mockRejectedValueOnce(ended)
    const screen = await renderWithProviders(<HostScreen />)
    await act(async () => {
      await fireEvent.press(await screen.findByTestId('start-party'))
    })

    expect(await screen.findByText(/closed the connection before it finished/, {}, { timeout: 5_000 })).toBeTruthy()
    expect(screen.getByText('Try again')).toBeTruthy()

    await act(async () => {
      await fireEvent.press(screen.getByTestId('start-party'))
    })
    expect(await screen.findByTestId('party-total', {}, { timeout: 5_000 })).toBeTruthy()
    expect(wallet.current!.sendTransactions).toHaveBeenCalledTimes(2)
  })
})
