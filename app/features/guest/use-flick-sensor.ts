import { useEffect, useRef } from 'react'
import { Accelerometer } from 'expo-sensors'
import { createFlickDetector } from '@owambe/core'

/** Calls `onFlick` for each sharp flick of the phone while `enabled`. */
export function useFlickSensor(enabled: boolean, onFlick: () => void) {
  const handler = useRef(onFlick)
  handler.current = onFlick

  useEffect(() => {
    if (!enabled) return
    const detector = createFlickDetector()
    Accelerometer.setUpdateInterval(20)
    const subscription = Accelerometer.addListener(({ x, y, z, timestamp }) => {
      // Expo reports seconds on Android; the detector wants milliseconds.
      const t = timestamp > 1e11 ? timestamp : timestamp * 1000
      if (detector.push({ x, y, z, t })) handler.current()
    })
    return () => subscription.remove()
  }, [enabled])
}
