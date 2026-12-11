import { SeekerWalletAccount, useSeekerWallet } from '@/components/seeker-wallet-provider'
import { AppActionButton } from '@/components/app-action-button'
import { ellipsify } from '@/utils/ellipsify'

export function AccountFeatureSignIn({ account }: { account?: SeekerWalletAccount }) {
  const { chain, identity, signIn } = useSeekerWallet()

  return (
    <AppActionButton
      onPress={async () => {
        const result = await signIn({
          address: account?.address,
          chainId: chain,
          uri: identity.uri,
        })
        return {
          description: `signed in as ${ellipsify(result.address, 6)}`,
          status: 'success',
          title: 'Sign in',
        } as const
      }}
      icon="wallet"
      title={account ? `Sign in with ${account.label}` : 'Sign in and connect'}
    />
  )
}
