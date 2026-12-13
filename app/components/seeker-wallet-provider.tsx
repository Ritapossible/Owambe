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
import { readSignedTransaction, retryOnExpiredBlockhash, signingMode } from '@/utils/wallet-send'
import { withWalletRetry } from '@/utils/wallet-connect'
import { walletFeeInstructions } from '@owambe/core'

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
      await configureOnce({ associationTimeoutMs: ASSOCIATION_TIMEOUT_MS, chain, identity })
      const restored = await SeekerConnect.restore()
      return restored?.chain === chain ? restored : null
    },
  })
  const client = useMemo(() => createOwambeClient(cluster, backupUrls), [backupUrls, cluster])

  const value = useMemo<SeekerWalletContextValue>(() => {
    const account = toAccount(authorization)

    async function seeker() {
      await configureOnce({ associationTimeoutMs: ASSOCIATION_TIMEOUT_MS, chain, identity })
      return SeekerConnect
    }

    /**
     * One wallet request, sent again once if Phantom refused its own stored token or lost the request
     * while being unlocked (see utils/wallet-connect.ts). Picks up whatever the SDK stored meanwhile.
     */
    async function ask<T>(request: (sdk: typeof SeekerConnect) => Promise<T>): Promise<T> {
      const sdk = await seeker()
      const hadToken = !!(await sdk.restore().catch(() => null))
      try {
        return await withWalletRetry(hadToken, () => request(sdk))
      } finally {
        await refreshAuthorization()
      }
    }

    async function setAuthorization(next: StoredAuthorization | null) {
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData(queryKey, next)
    }

    /** Picks up what the wallet SDK stored during a wallet launch (a renewed or forgotten authorization). */
    async function refreshAuthorization() {
      const stored = await SeekerConnect.restore().catch(() => undefined)
      if (stored === undefined) return
      await setAuthorization(stored?.chain === chain ? stored : null)
    }

    /**
     * Build, sign and send one wallet transaction. The blockhash is fetched last, at 'confirmed' (the
     * newest Solana will accept, so it lives longest), just before the wallet opens: the wallet has to
     * sign it, so it can't be fetched any later.
     */
    async function signAndSend(address: Address, instructions: Instruction[]): Promise<string> {
      const { value: latestBlockhash } = await client.rpc.getLatestBlockhash({ commitment: 'confirmed' }).send()
      const transaction = pipe(
        createTransactionMessage({ version: 0 }),
        (message) => setTransactionMessageFeePayer(address, message),
        (message) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, message),
        (message) => appendTransactionMessageInstructions([...walletFeeInstructions(), ...instructions], message),
        compileTransaction,
      )
      const payload = new Uint8Array(getTransactionEncoder().encode(transaction))
      // Everything slow (the blockhash above, the send below) happens outside the wallet session,
      // so the wallet only has to show one approval and answer.
      // Signed by the wallet, sent by Owambe to devnet: the wallet's own network setting can't move it.
      if (signingMode(authorization?.capabilities) === 'sign-and-send') {
        const [signature] = await ask((sdk) => sdk.signAndSendTransactions([payload]))
        return getBase58Decoder().decode(signature)
      }
      const [signed] = await ask((sdk) => sdk.signTransactions([payload]))
      const { signature, wire } = readSignedTransaction(signed)
      await client.rpc.sendTransaction(wire, { encoding: 'base64', preflightCommitment: 'confirmed' }).send()
      return signature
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
        const next = await ask((sdk) => sdk.connect())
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
        return retryOnExpiredBlockhash(() => signAndSend(address, instructions))
      },
      async signIn(payload) {
        return ask((sdk) => sdk.signIn(payload))
      },
      async signMessages(message) {
        const { address } = connected()
        const [signed] = await ask((sdk) => sdk.signMessages([address], [message]))
        return signed
      },
    }
  }, [authorization, chain, client, identity, queryClient, queryKey])

  return <SeekerWalletContext.Provider value={value}>{children}</SeekerWalletContext.Provider>
}

/**
 * Configures Seeker Connect only when the settings change. Each configure makes a new native client,
 * so doing it before every request is wasted work (the stored token lives on the phone either way).
 */
let configured: string | undefined
async function configureOnce(config: Parameters<typeof SeekerConnect.configure>[0]) {
  const key = JSON.stringify(config)
  if (key === configured) return
  await SeekerConnect.configure(config)
  configured = key
}

function toAccount(authorization: StoredAuthorization | null | undefined): SeekerWalletAccount | undefined {
  const account = authorization?.accounts[0]
  return account ? { address: account.address as Address, label: account.label ?? account.address } : undefined
}
