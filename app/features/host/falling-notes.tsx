import { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { ReceivedNote } from '@owambe/core'
import { colors, fonts } from '@/constants/app-styles'
import { Drop, NOTE_HEIGHT, NOTE_WIDTH, planDrops } from './drops'

/**
 * Notes that flutter down the celebrant's screen as guests spray, like naira at a real owambe.
 * Purely for show: it sits over the screen, takes no touches and is hidden from screen readers.
 * Turned off when the phone asks for reduced motion.
 */
export function FallingNotes({ notes, enabled }: { notes: readonly ReceivedNote[]; enabled: boolean }) {
  const { width, height } = useWindowDimensions()
  const [drops, setDrops] = useState<Drop[]>([])
  const [reduceMotion, setReduceMotion] = useState(false)
  const seen = useRef(new Set<string>())
  const inFlight = useRef(0)

  useEffect(() => {
    let active = true
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => active && setReduceMotion(on))
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion)
    return () => {
      active = false
      sub.remove()
    }
  }, [])

  useEffect(() => {
    if (!enabled || reduceMotion) {
      // Mark them seen so they don't all fall at once if motion is turned back on.
      for (const n of notes) seen.current.add(n.signature)
      return
    }
    const next = planDrops(notes, seen.current, { width, now: Date.now(), inFlight: inFlight.current })
    if (next.length === 0) return
    inFlight.current += next.length
    setDrops((prev) => [...prev, ...next])
  }, [enabled, notes, reduceMotion, width])

  function landed(id: string) {
    inFlight.current = Math.max(0, inFlight.current - 1)
    setDrops((prev) => prev.filter((d) => d.id !== id))
  }

  if (drops.length === 0) return null
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      testID="falling-notes"
    >
      {drops.map((d) => (
        <FallingNote drop={d} height={height} key={d.id} onLanded={landed} />
      ))}
    </View>
  )
}

function FallingNote({ drop, height, onLanded }: { drop: Drop; height: number; onLanded: (id: string) => void }) {
  const progress = useRef(new Animated.Value(0)).current

  useEffect(() => {
    const fall = Animated.timing(progress, {
      toValue: 1,
      delay: drop.delay,
      duration: drop.duration,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    })
    fall.start(({ finished }) => finished && onLanded(drop.id))
    return () => fall.stop()
    // Each note animates once; onLanded only removes it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drop.id])

  const sway = 22 * drop.sway
  const transform = [
    { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-NOTE_HEIGHT * 2, height + NOTE_HEIGHT] }) },
    {
      translateX: progress.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, sway, 0, -sway, 0] }),
    },
    {
      rotate: progress.interpolate({
        inputRange: [0, 1],
        outputRange: [`${drop.tilt}deg`, `${drop.tilt + drop.spin}deg`],
      }),
    },
    // A paper note flips as it falls; squashing it on and off reads as a flutter.
    {
      scaleY: progress.interpolate({
        inputRange: [0, 0.2, 0.4, 0.6, 0.8, 1],
        outputRange: [1, 0.55, 1, 0.55, 1, 0.55],
      }),
    },
  ]

  return (
    <Animated.View style={[styles.note, { backgroundColor: drop.color, left: drop.x, transform }]}>
      <View style={styles.inner}>
        <Text numberOfLines={1} style={styles.label}>
          {drop.label}
        </Text>
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  note: {
    borderRadius: 4,
    elevation: 3,
    height: NOTE_HEIGHT,
    padding: 3,
    position: 'absolute',
    shadowColor: '#000',
    shadowOffset: { height: 2, width: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    top: 0,
    width: NOTE_WIDTH,
  },
  inner: {
    alignItems: 'center',
    borderColor: colors.gold,
    borderRadius: 2,
    borderWidth: 1.5,
    flex: 1,
    justifyContent: 'center',
  },
  label: { color: colors.cream, fontFamily: fonts.display, fontSize: 15 },
})
