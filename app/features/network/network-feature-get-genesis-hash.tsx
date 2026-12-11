import { Text } from 'react-native'
import { InfoRow } from '@/components/owambe-ui'
import { colors } from '@/constants/app-styles'
import { ellipsify } from '@/utils/ellipsify'
import { useNetworkGetGenesisHash } from './use-network-get-genesis-hash'

export function NetworkFeatureGetGenesisHash() {
  const { data, isError } = useNetworkGetGenesisHash()

  if (!data) {
    return isError ? (
      <InfoRow label="Genesis hash" testID="network-genesis" tone="danger">
        Couldn’t load
      </InfoRow>
    ) : (
      <InfoRow label="Genesis hash" loading testID="network-genesis" />
    )
  }

  // A failed refetch keeps the last known value, so label it instead of passing it off as current.
  return (
    <InfoRow label="Genesis hash" mono testID="network-genesis">
      {ellipsify(data, 8)}
      {isError ? <Text style={{ color: colors.danger }}> · refresh failed</Text> : null}
    </InfoRow>
  )
}
