import React from 'react'
import { Text, View } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'
import { Badge, Button, Card, Divider, Eyebrow, InfoRow, Notice } from '@/components/owambe-ui'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { theme } from '@/constants/app-styles'
import { formatError } from '@/utils/format-error'
import { hostOf } from '@/utils/rpc-fallback'
import { NetworkFeatureGetGenesisHash } from './network-feature-get-genesis-hash'
import { NetworkFeatureGetVersion } from './network-feature-get-version'
import { NetworkUiSelect } from './network-ui-select'
import { useNetwork } from './use-network'
import { useNetworkGetVersion } from './use-network-get-version'

export function NetworkFeatureIndex() {
  const { selectedNetwork, networks, setSelectedNetwork } = useNetwork()
  const { rpcUrl } = useSeekerWallet()
  const version = useNetworkGetVersion()
  const queryClient = useQueryClient()
  const [checking, setChecking] = React.useState(false)

  const reachable = !!version.data && !version.isError
  const through = rpcUrl?.()
  const backup = through !== undefined && through !== selectedNetwork.url

  async function checkAgain() {
    setChecking(true)
    try {
      // Every read on this screen (version, genesis hash, balance) goes again.
      await queryClient.refetchQueries({ type: 'active' })
    } finally {
      setChecking(false)
    }
  }

  return (
    <Card>
      <View style={theme.row}>
        <Eyebrow>Solana network</Eyebrow>
        {reachable ? (
          <Badge label="Reachable" tone="green" />
        ) : version.isError ? (
          <Badge label="Can’t reach" tone="danger" />
        ) : (
          <Badge label="Checking" tone="muted" />
        )}
      </View>
      <Text style={theme.heading}>Connected to {selectedNetwork.label}</Text>
      <Divider />
      {through ? (
        <InfoRow label="Through" mono testID="network-through">
          {hostOf(through)}
          {backup ? ' (backup)' : ''}
        </InfoRow>
      ) : null}
      <NetworkFeatureGetVersion />
      <NetworkFeatureGetGenesisHash />
      {version.isError ? <Notice tone="danger">{formatError(version.error)}</Notice> : null}
      <Button busy={checking} icon="refresh" kind="quiet" onPress={() => void checkAgain()} title="Check again" />
      <NetworkUiSelect networks={networks} selectedNetwork={selectedNetwork} setSelectedNetwork={setSelectedNetwork} />
    </Card>
  )
}
