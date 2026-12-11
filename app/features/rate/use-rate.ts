import { useQuery } from '@tanstack/react-query'
import { AppConfig } from '@/constants/app-config'
import { fetchRate } from './rate'

/** The live USDC price in naira, from CoinGecko through our proxy. Refreshed every 30 seconds. */
export function useRate() {
  return useQuery({
    queryKey: ['rate', AppConfig.rateUrl],
    queryFn: () => fetchRate(AppConfig.rateUrl),
    refetchInterval: 30_000,
    staleTime: 25_000,
  })
}
