import { useQuery } from '@tanstack/react-query'
import { AppConfig } from '@/constants/app-config'
import { fetchHistory, fetchRate, historyUrl } from './rate'

/** The live USDC price in naira, from CoinGecko through our proxy. Refreshed every 30 seconds. */
export function useRate() {
  return useQuery({
    queryKey: ['rate', AppConfig.rateUrl],
    queryFn: () => fetchRate(AppConfig.rateUrl),
    refetchInterval: 30_000,
    staleTime: 25_000,
  })
}

/** The last 24 hours of the naira price of USDC, for the celebrant's chart. Refreshed every 5 minutes. */
export function useRateHistory() {
  const url = historyUrl(AppConfig.rateUrl)
  return useQuery({
    enabled: !!url,
    queryKey: ['rate-history', url],
    queryFn: () => fetchHistory(url),
    refetchInterval: 5 * 60_000,
    staleTime: 4 * 60_000,
  })
}
