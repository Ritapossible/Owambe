import { View } from 'react-native'
import React from 'react'
import { SolanaCluster } from '@wallet-ui/react-native-kit'
import { Button } from '@/components/owambe-ui'
import { space } from '@/constants/app-styles'

/** Buttons for the other networks. The app ships with devnet only, so this is empty in the APK. */
export function NetworkUiSelect({
  networks,
  selectedNetwork,
  setSelectedNetwork,
}: {
  networks: SolanaCluster[]
  selectedNetwork: SolanaCluster
  setSelectedNetwork: (network: SolanaCluster) => void
}) {
  const others = networks.filter((i) => i.id !== selectedNetwork.id)
  if (!others.length) return null
  return (
    <View style={{ gap: space.sm }}>
      {others.map((network) => (
        <Button
          key={network.id}
          kind="quiet"
          onPress={() => setSelectedNetwork(network)}
          title={`Connect to ${network.label}`}
        />
      ))}
    </View>
  )
}
