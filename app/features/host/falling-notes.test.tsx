import { act, render } from '@testing-library/react-native'
import { AccessibilityInfo, Animated } from 'react-native'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ReceivedNote } from '@owambe/core'
import { FallingNotes } from './falling-notes'

function note(n: number, naira: number): ReceivedNote {
  return {
    signature: `sig${n}`,
    amount: 1n,
    nairaValue: naira,
    at: Date.now(),
    partyId: 'p',
    noteNo: n,
    naira,
    rate: 1450,
  }
}

// The test setup finishes every animation the moment it starts. Hold them instead, so a test can
// see a note mid-fall and then land it.
let landings: ((r: { finished: boolean }) => void)[] = []

describe('FallingNotes', () => {
  beforeEach(() => {
    landings = []
    vi.spyOn(Animated, 'timing').mockImplementation(
      () =>
        ({
          start: (done?: (r: { finished: boolean }) => void) => done && landings.push(done),
          stop: () => {},
          reset: () => {},
        }) as unknown as Animated.CompositeAnimation,
    )
  })
  afterEach(() => vi.restoreAllMocks())

  it('drops a note for each new spray while the party is on, and clears it once it lands', async () => {
    const screen = await render(<FallingNotes enabled notes={[]} />)
    expect(screen.queryByTestId('falling-notes', { includeHiddenElements: true })).toBeNull()

    await act(async () => {
      await screen.rerender(<FallingNotes enabled notes={[note(1, 500), note(2, 1000)]} />)
    })
    // Screen readers skip the shower, so the test has to look past that.
    expect(screen.getByText('₦500', { includeHiddenElements: true })).toBeTruthy()
    expect(screen.getByText('₦1,000', { includeHiddenElements: true })).toBeTruthy()

    await act(async () => {
      for (const land of landings) land({ finished: true })
    })
    expect(screen.queryByTestId('falling-notes', { includeHiddenElements: true })).toBeNull()
  })

  it('stays still once the party has ended', async () => {
    const screen = await render(<FallingNotes enabled={false} notes={[note(1, 500)]} />)
    expect(screen.queryByTestId('falling-notes', { includeHiddenElements: true })).toBeNull()
  })

  it('stays still when the phone asks for reduced motion', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true)
    const screen = await render(<FallingNotes enabled notes={[]} />)
    await act(async () => {})
    await act(async () => {
      await screen.rerender(<FallingNotes enabled notes={[note(1, 500)]} />)
    })
    expect(screen.queryByTestId('falling-notes', { includeHiddenElements: true })).toBeNull()
  })
})
