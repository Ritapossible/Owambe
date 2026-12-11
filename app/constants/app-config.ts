import { DappIdentity } from '@solana-mobile/seeker-connect-react-native'
import { createSolanaDevnet, SolanaCluster } from '@wallet-ui/react-native-kit'
import { Address } from '@solana/kit'
import { DEVNET_USDC_MINT } from '@owambe/core'

/**
 * Public settings only. EXPO_PUBLIC_* values are compiled into the APK, so nothing secret goes
 * here: the CoinGecko key lives on the rate proxy (proxy/), never in the app.
 */
export class AppConfig {
  static identity: DappIdentity = { name: 'Owambe', uri: 'https://github.com/Ritapossible/Owambe' }
  static networks: SolanaCluster[] = [
    createSolanaDevnet({ url: process.env.EXPO_PUBLIC_RPC_URL || 'https://api.devnet.solana.com' }),
  ]
  /**
   * The rate proxy's /api/rate address. Defaults to the deployed proxy (proxy/ on Vercel), so a
   * build made without EXPO_PUBLIC_RATE_URL still gets the naira rate.
   */
  static rateUrl: string = process.env.EXPO_PUBLIC_RATE_URL || 'https://owambe-proxy.vercel.app/api/rate'
  static usdcMint: Address = DEVNET_USDC_MINT
  static explorerSuffix = '?cluster=devnet'
  /** Pouch sizes and note sizes offered to guests, in naira. */
  static pouchChoices = [5_000, 10_000, 20_000, 50_000]
  static noteChoices = [200, 500, 1_000]
}
