import {
  DappIdentity,
  SeekerConnect,
  SeekerSignInPayload,
  SeekerSignInResult,
  StoredAuthorization,
} from '@solana-mobile/seeker-connect-react-native'
import {
  Address,
  appendTransactionMessageInstructions,
  compileTransaction,
  createTransactionMessage,
  getBase58Decoder,
  getTransactionEncoder,
  Instruction,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
} from '@solana/kit'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Client, SolanaCluster } from '@wallet-ui/react-native-kit'
import { createContext, PropsWithChildren, useContext, useMemo } from 'react'
import { createOwambeClient } from '@/components/solana-client'
import { readSignedTransaction, signingMode } from '@/utils/wallet-send'
import { connectWithFallback, mustSignOnly, usableChain } from '@/utils/wallet-connect'

/**
 * How long the wallet app may take to open and answer the first handshake. The SDK's 30 seconds
 * is tight when the wallet has to be unlocked first (Phantom asks for a PIN or fingerprint).
 */
const ASSOCIATION_TIMEOUT_MS = 60_000

export interface SeekerWalletAccount {
  address: Address
  label: string
}

export interface SeekerWalletContextValue {
  account?: SeekerWalletAccount
  chain: string
  client: Client
  /** The RPC address that answered last (missing in tests that mock the wallet). */
  rpcUrl?: () => string
  connect: () => Promise<SeekerWalletAccount>
  disconnect: () => Promise<void>
  identity: DappIdentity
  sendTransactions: (instructions: Instruction[]) => Promise<string>
  signIn: (payload?: SeekerSignInPayload) => Promise<SeekerSignInResult>
  signMessages: (message: Uint8Array) => Promise<Uint8Array>
}

const SeekerWalletContext = createContext<SeekerWalletContextValue>({} as SeekerWalletContextValue)

export function useSeekerWallet() {
  return useContext(SeekerWalletContext)
}

export function SeekerWalletProvider({
  backupUrls,
  children,
  cluster,
  identity,
}: PropsWithChildren<{ backupUrls?: readonly string[]; cluster: SolanaCluster; identity: DappIdentity }>) {
  const chain = cluster.id
  const queryClient = useQueryClient()
  const queryKey = useMemo(() => ['seeker-authorization', chain], [chain])
  const { data: authorization } = useQuery({
    queryKey,
    queryFn: async () => {
      await SeekerConnect.configure({ associationTimeoutMs: ASSOCIATION_TIMEOUT_MS, chain, identity })
      const restored = await SeekerConnect.restore()
      return usableChain(restored, chain) ? restored : null
    },
  })
  const client = useMemo(() => createOwambeClient(cluster, backupUrls), [backupUrls, cluster])

  const value = useMemo<SeekerWalletContextValue>(() => {
    const account = toAccount(authorization)

    // Configured for the chain the wallet actually agreed to, so its stored token is reused, not refused.
    async function seeker() {
      await SeekerConnect.configure({
        associationTimeoutMs: ASSOCIATION_TIMEOUT_MS,
        chain: authorization?.chain ?? chain,
        identity,
      })
      return SeekerConnect
    }

    async function setAuthorization(next: StoredAuthorization | null) {
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData(queryKey, next)
    }

    /** Picks up what the wallet SDK stored during a wallet launch (a renewed or forgotten authorization). */
    async function refreshAuthorization() {
      const stored = await SeekerConnect.restore().catch(() => undefined)
      if (stored === undefined) return
      await setAuthorization(usableChain(stored, chain) ? stored : null)
    }

    function connected() {
      if (!account) throw new Error('Connect a wallet first')
      return account
    }

    return {
      account,
      chain,
      client,
      rpcUrl: client.rpcUrl,
      async connect() {
        const next = await connectWithFallback(
          SeekerConnect,
          { associationTimeoutMs: ASSOCIATION_TIMEOUT_MS, identity },
          chain,
        )
        await setAuthorization(next)
        return toAccount(next)!
      },
      async disconnect() {
        await (await seeker()).disconnect()
        await setAuthorization(null)
      },
      identity,
      async sendTransactions(instructions) {
        const { address } = connected()
        const { value: latestBlockhash } = await client.rpc.getLatestBlockhash().send()
        const transaction = pipe(
          createTransactionMessage({ version: 0 }),
          (message) => setTransactionMessageFeePayer(address, message),
          (message) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, message),
          (message) => appendTransactionMessageInstructions(instructions, message),
          compileTransaction,
        )
        const payload = new Uint8Array(getTransactionEncoder().encode(transaction))
        // Everything slow (the blockhash above, the send below) happens outside the wallet session,
        // so the wallet only has to show one approval and answer.
        let signed: Uint8Array
        try {
          // A wallet connected on mainnet (see utils/wallet-connect.ts) would send to mainnet: sign only.
          const mode = mustSignOnly(authorization, chain) ? 'sign' : signingMode(authorization?.capabilities)
          if (mode === 'sign-and-send') {
            const [signature] = await (await seeker()).signAndSendTransactions([payload])
            return getBase58Decoder().decode(signature)
          }
          const results = await (await seeker()).signTransactions([payload])
          signed = results[0]
        } finally {
          await refreshAuthorization()
        }
        const { signature, wire } = readSignedTransaction(signed)
        await client.rpc.sendTransaction(wire, { encoding: 'base64', preflightCommitment: 'confirmed' }).send()
        return signature
      },
      async signIn(payload) {
        const client = await seeker()
        const result = await client.signIn(payload)
        await setAuthorization(await client.restore())
        return result
      },
      async signMessages(message) {
        const { address } = connected()
        const [signed] = await (await seeker()).signMessages([address], [message])
        return signed
      },
    }
  }, [authorization, chain, client, identity, queryClient, queryKey])

  return <SeekerWalletContext.Provider value={value}>{children}</SeekerWalletContext.Provider>
}

function toAccount(authorization: StoredAuthorization | null | undefined): SeekerWalletAccount | undefined {
  const account = authorization?.accounts[0]
  return account ? { address: account.address as Address, label: account.label ?? account.address } : undefined
}
