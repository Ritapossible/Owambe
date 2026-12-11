import { Text, View } from 'react-native'
import React from 'react'
import { Badge, Card, Divider, Eyebrow, InfoRow } from '@/components/owambe-ui'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { space, theme } from '@/constants/app-styles'
import { AccountFeatureConnect } from '@/features/account/account-feature-connect'
import { AccountFeatureDisconnect } from '@/features/account/account-feature-disconnect'
import { AccountFeatureGetBalance } from '@/features/account/account-feature-get-balance'
import { AccountFeatureSignIn } from '@/features/account/account-feature-sign-in'
import { AccountFeatureSignMessage } from '@/features/account/account-feature-sign-message'
import { AccountFeatureSignTransaction } from '@/features/account/account-feature-sign-transaction'
import { ellipsify } from '@/utils/ellipsify'

export function AccountFeatureIndex() {
  const { account } = useSeekerWallet()

  if (!account) {
    return (
      <Card>
        <View style={theme.row}>
          <Eyebrow>Your wallet</Eyebrow>
          <Badge label="Not connected" tone="muted" />
        </View>
        <Text style={theme.body}>Connect the wallet you’ll host or spray with.</Text>
        <AccountFeatureConnect />
        <AccountFeatureSignIn />
      </Card>
    )
  }

  return (
    <View style={{ gap: space.lg }}>
      <Card>
        <View style={theme.row}>
          <Eyebrow>Your wallet</Eyebrow>
          <Badge label="Connected" tone="green" />
        </View>
        <Text numberOfLines={1} style={theme.heading}>
          Connected to {account.label}
        </Text>
        <Divider />
        <InfoRow label="Address" mono>
          {ellipsify(account.address, 6)}
        </InfoRow>
        <AccountFeatureGetBalance address={account.address} />
      </Card>
      <Card>
        <Eyebrow>Try your wallet</Eyebrow>
        <Text style={theme.muted}>
          Each button opens your wallet to approve. The test transaction only writes a short note on devnet and costs a
          tiny devnet fee.
        </Text>
        <AccountFeatureSignMessage address={account.address} />
        <AccountFeatureSignTransaction address={account.address} />
        <AccountFeatureDisconnect />
      </Card>
    </View>
  )
}
