import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Address } from '@solana/kit'
import { AppActionButton } from '@/components/app-action-button'

export function AccountFeatureSignMessage({ address }: { address: Address }) {
  const { signMessages } = useSeekerWallet()

  return (
    <AppActionButton
      onPress={async () => {
        await signMessages(new TextEncoder().encode(`Signing a message with ${address}`))
        return { description: 'your wallet signed it', status: 'success', title: 'Sign message' } as const
      }}
      icon="pen"
      title="Sign message"
    />
  )
}
