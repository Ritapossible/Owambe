import { createDefaultRpcTransport, createSolanaRpcFromTransport, createSolanaRpcSubscriptions } from '@solana/kit'
import { Client, SolanaCluster } from '@wallet-ui/react-native-kit'
import { createFallbackTransport, FallbackOptions, rpcAddresses } from '@/utils/rpc-fallback'

export type OwambeClient = Client & {
  /** The RPC address that answered last. */
  rpcUrl(): string
}

/**
 * The app's Solana client. Every RPC call goes to the cluster's address first and moves on to each
 * backup when it can't be reached, with a time limit, so a screen never waits forever and a phone
 * whose DNS can't find one host still gets through another.
 */
export function createOwambeClient(
  cluster: Pick<SolanaCluster, 'url'> & { urlWs?: string },
  backups: readonly string[] = [],
  options?: FallbackOptions,
): OwambeClient {
  const transport = createFallbackTransport(
    rpcAddresses(cluster.url, backups).map((url) => ({ url, transport: createDefaultRpcTransport({ url }) })),
    options,
  )
  const rpc = createSolanaRpcFromTransport(transport)
  // Nothing in the app subscribes today; the client shape still wants it, and it opens no socket
  // until something does.
  const rpcSubscriptions = createSolanaRpcSubscriptions(cluster.urlWs ?? cluster.url.replace(/^http/, 'ws'))
  return { rpc, rpcSubscriptions, rpcUrl: () => transport.currentUrl() }
}
