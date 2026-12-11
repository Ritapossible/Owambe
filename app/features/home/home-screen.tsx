import { Link, useRouter } from 'expo-router'
import { ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AccountFeatureConnect } from '@/features/account/account-feature-connect'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Button } from '@/components/owambe-ui'
import { RateLine } from '@/features/rate/rate-line'
import { theme } from '@/constants/app-styles'
import { ellipsify } from '@/utils/ellipsify'

export function HomeScreen() {
  const { account, disconnect } = useSeekerWallet()
  const router = useRouter()

  return (
    <SafeAreaView style={theme.screen}>
      <ScrollView contentContainerStyle={theme.scroll}>
        <Text style={theme.hero}>Owambe</Text>
        <Text style={theme.body}>
          Spray the celebrant from your own wallet. Each flick sends a naira note in USDC, priced live, straight to
          them. No cash, no card, nobody in the middle holding the money.
        </Text>

        <View style={theme.card}>
          {account ? (
            <View style={theme.row}>
              <Text style={theme.body}>Wallet {ellipsify(account.address, 4)}</Text>
              <Text accessibilityRole="button" onPress={() => void disconnect()} style={theme.link}>
                Disconnect
              </Text>
            </View>
          ) : (
            <>
              <Text style={theme.body}>Connect your wallet to start.</Text>
              <AccountFeatureConnect />
            </>
          )}
        </View>

        <Button kind="gold" title="I’m the celebrant" onPress={() => router.push('/host')} testID="go-host" />
        <Button title="I’m a guest: spray" onPress={() => router.push('/guest')} testID="go-guest" />

        <RateLine />
        <Text style={theme.muted}>
          Runs on Solana devnet with test USDC. Get some from Circle’s faucet (faucet.circle.com) and a little devnet
          SOL for fees.
        </Text>
        <Link href="/wallet" style={theme.link}>
          Wallet and network check
        </Link>
      </ScrollView>
    </SafeAreaView>
  )
}
