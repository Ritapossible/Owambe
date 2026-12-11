import { Linking, Text } from 'react-native'
import React from 'react'
import { Card, Eyebrow, InfoRow, Screen, ScreenTitle } from '@/components/owambe-ui'
import { AppConfig } from '@/constants/app-config'
import { theme } from '@/constants/app-styles'
import { AccountFeatureIndex } from '@/features/account/account-feature-index'
import { NetworkFeatureIndex } from '@/features/network/network-feature-index'

export default function WalletCheckScreen() {
  return (
    <Screen>
      <ScreenTitle
        body="Make sure your wallet and the Solana devnet connection both work before you host or spray."
        eyebrow="Before the party"
        title="Ready to party?"
      />
      <AccountFeatureIndex />
      <NetworkFeatureIndex />
      <Card>
        <Eyebrow>About this app</Eyebrow>
        <InfoRow label="App">{AppConfig.identity.name}</InfoRow>
        <InfoRow label="Network">Solana devnet (test money)</InfoRow>
        <Text
          accessibilityRole="link"
          onPress={() => void Linking.openURL(AppConfig.identity.uri)}
          style={[theme.muted, theme.link]}
        >
          Source code on GitHub
        </Text>
      </Card>
    </Screen>
  )
}
