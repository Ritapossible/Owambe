import { Text } from 'react-native'
import { Address } from '@solana/kit'
import { InfoRow } from '@/components/owambe-ui'
import { colors } from '@/constants/app-styles'
import { useAccountGetBalance } from '@/features/account/use-account-get-balance'
import { lamportsToSol } from '@/utils/lamports-to-sol'

export function AccountFeatureGetBalance({ address }: { address: Address }) {
  const balance = useAccountGetBalance({ address })
  const value = balance.data?.value

  // Keep 'loading', 'error' and an actual zero balance apart, so a failed read never renders as 0 SOL.
  if (value === undefined) {
    return balance.isError ? (
      <InfoRow label="Balance" testID="wallet-balance" tone="danger">
        Couldn’t load
      </InfoRow>
    ) : (
      <InfoRow label="Balance" loading testID="wallet-balance" />
    )
  }

  // A failed refetch keeps the last known value, so label it instead of passing it off as current.
  return (
    <InfoRow label="Balance" testID="wallet-balance">
      {lamportsToSol(value)} SOL
      {balance.isError ? <Text style={{ color: colors.danger }}> · refresh failed</Text> : null}
    </InfoRow>
  )
}
