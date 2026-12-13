import { DappIdentity } from '@solana-mobile/seeker-connect-react-native'
import { createSolanaDevnet, SolanaCluster } from '@wallet-ui/react-native-kit'
import { Address } from '@solana/kit'
import { DEVNET_USDC_MINT } from '@owambe/core'

/**
 * Public settings only. EXPO_PUBLIC_* values are compiled into the APK, so nothing secret goes
 * here: the CoinGecko key lives on the rate proxy (proxy/), never in the app.
 */
export class AppConfig {
  /** Owambe's website: the landing page and the rate proxy share it (proxy/ on Vercel). */
  static siteUrl = 'https://owambe-proxy.vercel.app'
  /**
   * What wallets show when Owambe asks to connect. The icon path is relative to `uri`, and the site
   * serves /.well-known/assetlinks.json so a wallet can check this app really belongs to the site.
   */
  static identity: DappIdentity = { name: 'Owambe', uri: AppConfig.siteUrl, icon: 'apple-touch-icon.png' }
  /**
   * The rate proxy's /api/rate address. Defaults to the deployed proxy (proxy/ on Vercel), so a
   * build made without EXPO_PUBLIC_RATE_URL still gets the naira rate.
   */
  static rateUrl: string = process.env.EXPO_PUBLIC_RATE_URL || 'https://owambe-proxy.vercel.app/api/rate'
  /** The devnet RPC tried first. EXPO_PUBLIC_RPC_URL replaces it (a keyed RPC, a local validator). */
  static rpcUrl: string = process.env.EXPO_PUBLIC_RPC_URL || 'https://api.devnet.solana.com'
  /**
   * Backup devnet addresses, tried in turn when the first can't be reached (a VPN or carrier DNS
   * that can't find api.devnet.solana.com). The proxy's /api/rpc relay sits on the same host as the
   * rate, which a phone that gets the naira rate can already reach.
   */
  static rpcBackups: string[] = [
    'https://api.devnet.solana.com',
    ...(/\/api\/rate\/?$/.test(AppConfig.rateUrl) ? [AppConfig.rateUrl.replace(/\/api\/rate\/?$/, '/api/rpc')] : []),
    'https://solana-devnet.api.onfinality.io/public',
  ]
  static networks: SolanaCluster[] = [createSolanaDevnet({ url: AppConfig.rpcUrl })]
  static usdcMint: Address = DEVNET_USDC_MINT
  static explorerSuffix = '?cluster=devnet'
  /** Pouch sizes and note sizes offered to guests, in naira. */
  static pouchChoices = [5_000, 10_000, 20_000, 50_000]
  static noteChoices = [200, 500, 1_000]
}
