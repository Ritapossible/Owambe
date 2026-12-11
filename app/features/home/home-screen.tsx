import { Link, useRouter } from 'expo-router'
import { Text, View, ViewStyle } from 'react-native'
import { AccountFeatureConnect } from '@/features/account/account-feature-connect'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Badge, Button, Card, Eyebrow, Icon, Screen, Wordmark } from '@/components/owambe-ui'
import { RateLine } from '@/features/rate/rate-line'
import { colors, fonts, radius, space, theme } from '@/constants/app-styles'
import { ellipsify } from '@/utils/ellipsify'

export function HomeScreen() {
  const { account, disconnect } = useSeekerWallet()
  const router = useRouter()

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']}>
      <View style={[theme.row, { paddingTop: space.sm }]}>
        <Wordmark size={40} />
        <Badge label="Devnet" tone="muted" />
      </View>

      <View style={{ gap: space.md, paddingTop: space.lg }}>
        <Eyebrow>Spray money, the digital way</Eyebrow>
        <Text style={theme.hero}>
          Make it <Text style={{ color: colors.gold }}>rain</Text> on the celebrant.
        </Text>
        <Text style={theme.body}>
          Spray the celebrant from your own wallet. Each flick sends a naira note in USDC, priced live, straight to
          them. No cash, no card, nobody in the middle holding the money.
        </Text>
      </View>

      <NoteFan />

      <Card>
        {account ? (
          <View style={theme.row}>
            <View style={{ alignItems: 'center', flexDirection: 'row', gap: space.md }}>
              <View style={walletDot}>
                <Icon color={colors.green} name="wallet" size={18} />
              </View>
              <View>
                <Eyebrow color={colors.muted}>Wallet</Eyebrow>
                <Text style={[theme.strong, { fontFamily: fonts.mono, fontSize: 15 }]}>
                  {ellipsify(account.address, 4)}
                </Text>
              </View>
            </View>
            <Text accessibilityRole="button" onPress={() => void disconnect()} style={theme.link}>
              Disconnect
            </Text>
          </View>
        ) : (
          <>
            <Text style={theme.strong}>Connect your wallet to start.</Text>
            <AccountFeatureConnect />
          </>
        )}
      </Card>

      <Button
        icon="party"
        kind="gold"
        onPress={() => router.push('/host')}
        testID="go-host"
        title="I’m the celebrant"
      />
      <Button icon="sparkle" onPress={() => router.push('/guest')} testID="go-guest" title="I’m a guest: spray" />

      <View style={{ gap: space.sm, paddingTop: space.sm }}>
        <RateLine />
        <Text style={theme.muted}>
          Runs on Solana devnet with test USDC. Get some from Circle’s faucet (faucet.circle.com) and a little devnet
          SOL for fees.
        </Text>
        <Link href="/wallet" style={[theme.muted, { textDecorationLine: 'underline' }]}>
          Wallet and network check
        </Link>
      </View>
    </Screen>
  )
}

/** Three notes fanned like the logo, as a small hero illustration. */
function NoteFan() {
  const notes = [
    { bg: colors.note200, label: '₦200', rotate: '-14deg', x: -96 },
    { bg: colors.note1000, label: '₦1,000', rotate: '12deg', x: 96 },
    { bg: colors.gold, label: '₦500', rotate: '-2deg', x: 0, ink: true },
  ]
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ alignItems: 'center', height: 120, justifyContent: 'center' }}
    >
      {notes.map((n) => (
        <View
          key={n.label}
          style={[note, { backgroundColor: n.bg, transform: [{ translateX: n.x }, { rotate: n.rotate }] }]}
        >
          <View style={noteInner}>
            <Text style={{ color: n.ink ? colors.purple : colors.cream, fontFamily: fonts.display, fontSize: 18 }}>
              {n.label}
            </Text>
          </View>
        </View>
      ))}
    </View>
  )
}

const note: ViewStyle = {
  borderRadius: 6,
  elevation: 6,
  height: 74,
  padding: 4,
  position: 'absolute',
  shadowColor: '#000',
  shadowOffset: { height: 6, width: 0 },
  shadowOpacity: 0.35,
  shadowRadius: 10,
  width: 120,
}

const noteInner: ViewStyle = {
  alignItems: 'center',
  borderColor: 'rgba(255,248,231,0.45)',
  borderRadius: 3,
  borderWidth: 1.5,
  flex: 1,
  justifyContent: 'center',
}

const walletDot: ViewStyle = {
  alignItems: 'center',
  backgroundColor: colors.greenSoft,
  borderRadius: radius.pill,
  height: 36,
  justifyContent: 'center',
  width: 36,
}
