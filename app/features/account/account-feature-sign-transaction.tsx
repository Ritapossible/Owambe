import { getAddMemoInstruction } from '@solana-program/memo'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Address, Instruction } from '@solana/kit'
import { AppActionButton } from '@/components/app-action-button'
import { ellipsify } from '@/utils/ellipsify'

export function AccountFeatureSignTransaction({ address }: { address: Address }) {
  const { sendTransactions } = useSeekerWallet()

  return (
    <AppActionButton
      onPress={async () => {
        const instructions: Instruction[] = [
          // You can add more instructions here
          getAddMemoInstruction({ memo: `gm from Mobile Wallet Adapter - ${address}` }),
        ]

        const signature = await sendTransactions(instructions)

        return {
          description: `sent (${ellipsify(signature, 8)})`,
          status: 'success',
          title: 'Send transaction',
        } as const
      }}
      icon="send"
      title="Send transaction"
    />
  )
}
