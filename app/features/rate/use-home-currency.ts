import { useCallback, useEffect, useState } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { HOME_CURRENCIES, HomeCurrency } from './rate'

const KEY = 'owambe.home-currency.v1'

/** The guest's own currency, if they picked one, kept on this phone. null means naira only. */
export function useHomeCurrency(): [HomeCurrency | null, (code: HomeCurrency | null) => void] {
  const [code, setCode] = useState<HomeCurrency | null>(null)
  useEffect(() => {
    void AsyncStorage.getItem(KEY)
      .then((saved) => (saved && saved in HOME_CURRENCIES ? setCode(saved as HomeCurrency) : undefined))
      .catch(() => undefined)
  }, [])
  const choose = useCallback((next: HomeCurrency | null) => {
    setCode(next)
    void (next ? AsyncStorage.setItem(KEY, next) : AsyncStorage.removeItem(KEY)).catch(() => undefined)
  }, [])
  return [code, choose]
}
