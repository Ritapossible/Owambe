import { Text } from 'react-native'
import { InfoRow } from '@/components/owambe-ui'
import { colors } from '@/constants/app-styles'
import { useNetworkGetVersion } from './use-network-get-version'

export function NetworkFeatureGetVersion() {
  const { data, isError } = useNetworkGetVersion()

  if (!data) {
    return isError ? (
      <InfoRow label="Version" testID="network-version" tone="danger">
        Couldn’t load
      </InfoRow>
    ) : (
      <InfoRow label="Version" loading testID="network-version" />
    )
  }

  // A failed refetch keeps the last known value, so label it instead of passing it off as current.
  return (
    <InfoRow label="Version" testID="network-version">
      {data.core} ({data.features}){isError ? <Text style={{ color: colors.danger }}> · refresh failed</Text> : null}
    </InfoRow>
  )
}
