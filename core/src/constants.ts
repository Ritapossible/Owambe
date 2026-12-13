import { address } from '@solana/kit';

/** Circle's USDC on Solana devnet (6 decimals). */
export const DEVNET_USDC_MINT = address('4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU');
/** Circle's USDC on Solana mainnet (6 decimals). */
export const MAINNET_USDC_MINT = address('EPjFWdd5AufLzSYSXBSk6rwX9JchCtbbWtyLsPBcBVzS');
export const USDC_DECIMALS = 6;

/**
 * SPL Memo v2, the memo program deployed on devnet and mainnet. Always pass this explicitly:
 * @solana-program/memo 0.16 defaults to a newer program address (Memo4c2p…) that the clusters
 * don't run, and a memo sent there fails with ProgramAccountNotFound.
 */
export const SPL_MEMO_PROGRAM_ADDRESS = address('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');

/** Default note size in naira. */
export const DEFAULT_NOTE_NAIRA = 1_000;
/** SOL sent to the phone key at arming to pay flick fees (0.002 SOL). */
export const DEFAULT_FEE_FUND_LAMPORTS = 2_000_000n;
/** Rent for one USDC (SPL token) account: the pouch's own, and the celebrant's if it is missing. */
export const TOKEN_ACCOUNT_RENT_LAMPORTS = 2_039_280n;
/** Base fee per signature on Solana. */
export const LAMPORTS_PER_SIGNATURE = 5_000n;
/** Refuse to arm or flick with a rate older than this. */
export const MAX_RATE_AGE_MS = 5 * 60 * 1000;
/** Minimum gap between two notes from one guest. */
export const NOTE_COOLDOWN_MS = 350;
/**
 * The naira prices the app accepts for 1 USDC. A rate outside this band is treated as a bad answer
 * (from CoinGecko, the proxy or a guest's memo) rather than priced with. Widen it if the naira moves
 * that far. The proxy keeps its own copy of these two numbers in proxy/src/rate.ts.
 */
export const MIN_NGN_PER_USDC = 500;
export const MAX_NGN_PER_USDC = 5_000;
/** How far a note's memo rate may sit from the celebrant's own fetched rate before it is ignored. */
export const MEMO_RATE_TOLERANCE = 0.05;

/** How far from $1 CoinGecko's USDC price may be before spraying pauses (1%). */
export const USDC_PEG_TOLERANCE = 0.01;
