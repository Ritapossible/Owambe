import { useQuery } from '@tanstack/react-query'
import { Address, getBase64Encoder } from '@solana/kit'
import { readPouch, remainingFor } from '@owambe/core'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'

export type PouchState = {
  /** USDC the guest's wallet holds (base units). */
  balance: bigint
  /** What the pouch key may still send; 0 when it is no longer the delegate. */
  remaining: bigint
  /** The pouch key is the account's delegate right now. */
  armed: boolean
  /** Lamports the pouch key holds for fees. */
  feeLamports: bigint
}

/** Reads the pouch from the chain: the guest's USDC account and the pouch key's SOL. */
export function usePouch({ guestAta, phoneKey, live }: { guestAta?: Address; phoneKey?: Address; live: boolean }) {
  const { chain, client } = useSeekerWallet()
  return useQuery({
    enabled: !!guestAta && !!phoneKey,
    queryKey: ['pouch', chain, guestAta, phoneKey],
    queryFn: async (): Promise<PouchState> => {
      const [account, lamports] = await Promise.all([
        client.rpc.getAccountInfo(guestAta!, { commitment: 'confirmed', encoding: 'base64' }).send(),
        client.rpc.getBalance(phoneKey!, { commitment: 'confirmed' }).send(),
      ])
      if (!account.value) return { balance: 0n, remaining: 0n, armed: false, feeLamports: lamports.value }
      const pouch = readPouch(getBase64Encoder().encode(account.value.data[0]))
      const remaining = remainingFor(pouch, phoneKey!)
      return { balance: pouch.balance, remaining, armed: pouch.delegate === phoneKey, feeLamports: lamports.value }
    },
    refetchInterval: live ? 4_000 : false,
  })
}
