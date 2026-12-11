import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PropsWithChildren } from 'react'
import { NetworkProvider } from '@/features/network/network-provider'
import { SeekerWalletProvider } from '@/components/seeker-wallet-provider'
import { AppConfig } from '@/constants/app-config'

// The RPC client already tries every devnet address with a time limit, so one more try is enough
// here: a screen shows its error within a minute instead of spinning.
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, retryDelay: 2_000 } } })
export function AppProviders({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
      <NetworkProvider
        networks={AppConfig.networks}
        render={({ selectedNetwork }) => (
          <SeekerWalletProvider
            backupUrls={selectedNetwork.id === 'solana:devnet' ? AppConfig.rpcBackups : undefined}
            cluster={selectedNetwork}
            identity={AppConfig.identity}
          >
            {children}
          </SeekerWalletProvider>
        )}
      />
    </QueryClientProvider>
  )
}
