import { vi } from 'vitest'

/**
 * Stand-ins for Expo native modules, which don't load outside a device. Each keeps just enough
 * behaviour for the screens under test.
 */
const secure = new Map<string, string>()
export const secureStoreData = secure

vi.mock('expo-secure-store', () => ({
  deleteItemAsync: vi.fn(async (key: string) => void secure.delete(key)),
  getItemAsync: vi.fn(async (key: string) => secure.get(key) ?? null),
  setItemAsync: vi.fn(async (key: string, value: string) => void secure.set(key, value)),
}))

vi.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Heavy: 'heavy', Light: 'light' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
  impactAsync: vi.fn(),
  notificationAsync: vi.fn(),
}))

vi.mock('expo-sensors', () => ({
  Accelerometer: { addListener: vi.fn(() => ({ remove: vi.fn() })), setUpdateInterval: vi.fn() },
}))

vi.mock('expo-camera', () => ({
  CameraView: () => null,
  useCameraPermissions: () => [{ granted: false }, vi.fn()],
}))

export const qrCode = { value: '' }
vi.mock('react-native-qrcode-svg', () => ({
  default: ({ value }: { value: string }) => {
    qrCode.value = value
    return null
  },
}))
