/**
 * Flick detector for accelerometer samples in g (Expo Sensors reports g, gravity included).
 *
 * A low-pass filter tracks gravity; the remainder is the phone's own motion. A flick is a short,
 * sharp spike in that motion above `threshold`. After a flick the detector ignores input for
 * `refractoryMs`, so one flick sends one note. Sustained moderate shaking (dancing) stays under the
 * threshold. The spray button gate lives outside this detector.
 */
export type Sample = { x: number; y: number; z: number; t: number };

export type FlickOptions = {
  /** Linear acceleration in g that counts as a flick. */
  threshold: number;
  /** Ignore input this long after a flick. */
  refractoryMs: number;
  /** Low-pass weight for the gravity estimate (0..1, higher = slower). */
  gravityAlpha: number;
};

export const DEFAULT_FLICK_OPTIONS: FlickOptions = { threshold: 1.6, refractoryMs: 350, gravityAlpha: 0.85 };

export function createFlickDetector(opts: Partial<FlickOptions> = {}) {
  const o = { ...DEFAULT_FLICK_OPTIONS, ...opts };
  let gravity: { x: number; y: number; z: number } | null = null;
  let lastFlickAt = -Infinity;

  return {
    /** Feed one sample; returns true when this sample completes a flick. */
    push(s: Sample): boolean {
      if (!gravity) {
        gravity = { x: s.x, y: s.y, z: s.z };
        return false;
      }
      const a = o.gravityAlpha;
      gravity = { x: a * gravity.x + (1 - a) * s.x, y: a * gravity.y + (1 - a) * s.y, z: a * gravity.z + (1 - a) * s.z };
      const lx = s.x - gravity.x;
      const ly = s.y - gravity.y;
      const lz = s.z - gravity.z;
      const magnitude = Math.sqrt(lx * lx + ly * ly + lz * lz);
      if (s.t - lastFlickAt < o.refractoryMs) return false;
      if (magnitude >= o.threshold) {
        lastFlickAt = s.t;
        return true;
      }
      return false;
    },
    reset() {
      gravity = null;
      lastFlickAt = -Infinity;
    },
  };
}
