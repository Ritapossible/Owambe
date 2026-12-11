import React, { useState } from 'react'
import { View } from 'react-native'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { ErrorText } from '@/components/owambe-ui'
import { space } from '@/constants/app-styles'
import { SeekerConnectButton } from '@solana-mobile/seeker-connect-react-native'

export function AccountFeatureConnect() {
  const { account, connect } = useSeekerWallet()
  const [error, setError] = useState<unknown>(null)

  return (
    <View style={{ alignSelf: 'stretch', gap: space.sm }}>
      <SeekerConnectButton
        enabled={!account}
        onPress={() => {
          setError(null)
          connect().catch(setError)
        }}
        style={{ height: 56 }}
        testID="connect-with-seeker"
      />
      <ErrorText error={error} />
    </View>
  )
}
