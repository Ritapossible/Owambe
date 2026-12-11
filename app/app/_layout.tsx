import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { colors, fonts } from '@/constants/app-styles'

export default function RootLayout() {
  return (
    <AppProviders>
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: colors.night },
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.night },
          headerTintColor: colors.cream,
          headerTitleStyle: { fontFamily: fonts.bold, fontSize: 18 },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="host" options={{ title: 'Your party' }} />
        <Stack.Screen name="guest" options={{ title: 'Spray' }} />
        <Stack.Screen
          name="wallet"
          options={{
            contentStyle: { backgroundColor: colors.paper },
            headerStyle: { backgroundColor: colors.purple },
            title: 'Wallet check',
          }}
        />
      </Stack>
      <StatusBar style="light" />
    </AppProviders>
  )
}
