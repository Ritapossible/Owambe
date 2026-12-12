import React, { useState } from 'react'
import { View } from 'react-native'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Button, ErrorText } from '@/components/owambe-ui'
import { space } from '@/constants/app-styles'

/**
 * Connect goes through Seeker Connect (Mobile Wallet Adapter), drawn as our own React Native button.
 * The SDK's `<SeekerConnectButton>` is a Jetpack Compose view, and the new architecture's renderer
 * measures views before they are attached to a window, which crashes Compose on launch
 * ("Cannot locate windowRecomposer"). Only the button is ours; `connect()` is the SDK's.
 */
export function AccountFeatureConnect() {
  const { account, connect } = useSeekerWallet()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  return (
    <View style={{ alignSelf: 'stretch', gap: space.sm }}>
      <Button
        busy={busy}
        disabled={!!account}
        icon="wallet"
        kind="gold"
        onPress={() => {
          setError(null)
          setBusy(true)
          connect()
            .catch(setError)
            .finally(() => setBusy(false))
        }}
        testID="connect-with-seeker"
        title="Connect wallet"
      />
      <ErrorText error={error} />
    </View>
  )
}
