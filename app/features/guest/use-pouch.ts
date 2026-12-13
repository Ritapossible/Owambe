import { useQuery } from '@tanstack/react-query'
import { Address, getBase64Encoder } from '@solana/kit'
import { readPouch } from '@owambe/core'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'

export type PouchState = {
  /** USDC the guest's own wallet holds (base units): what a top-up can draw on. */
  balance: bigint
  /** USDC in the pouch (base units): the most the pouch key can still send. */
  remaining: bigint
  /** The pouch's USDC account exists. */
  armed: boolean
  /** Lamports the pouch key holds for fees. */
  feeLamports: bigint
}

/** Reads the pouch from the chain: its own USDC account, the guest's USDC account and the pouch key's SOL. */
export function usePouch({
  guestAta,
  pouchAta,
  phoneKey,
  live,
}: {
  guestAta?: Address
  pouchAta?: Address
  phoneKey?: Address
  live: boolean
}) {
  const { chain, client } = useSeekerWallet()
  return useQuery({
    enabled: !!guestAta && !!pouchAta && !!phoneKey,
    queryKey: ['pouch', chain, guestAta, pouchAta, phoneKey],
    queryFn: async (): Promise<PouchState> => {
      const [pouch, guest, lamports] = await Promise.all([
        client.rpc.getAccountInfo(pouchAta!, { commitment: 'confirmed', encoding: 'base64' }).send(),
        client.rpc.getAccountInfo(guestAta!, { commitment: 'confirmed', encoding: 'base64' }).send(),
        client.rpc.getBalance(phoneKey!, { commitment: 'confirmed' }).send(),
      ])
      const read = (a: typeof pouch) => (a.value ? readPouch(getBase64Encoder().encode(a.value.data[0])).balance : 0n)
      return { balance: read(guest), remaining: read(pouch), armed: !!pouch.value, feeLamports: lamports.value }
    },
    refetchInterval: live ? 4_000 : false,
  })
}
