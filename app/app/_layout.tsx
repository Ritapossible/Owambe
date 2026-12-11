import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { colors } from '@/constants/app-styles'

export default function RootLayout() {
  return (
    <AppProviders>
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: colors.cream },
          headerStyle: { backgroundColor: colors.purple },
          headerTintColor: colors.cream,
          headerTitleStyle: { fontWeight: '800' },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="host" options={{ title: 'Your party' }} />
        <Stack.Screen name="guest" options={{ title: 'Spray' }} />
        <Stack.Screen name="wallet" options={{ title: 'Wallet check' }} />
      </Stack>
      <StatusBar style="light" />
    </AppProviders>
  )
}
