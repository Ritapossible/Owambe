import { describe, expect, it } from 'vitest'
import { AppConfig } from './app-config'

describe('AppConfig RPC addresses', () => {
  it('tries devnet first and keeps backups, including the proxy relay on the rate host', () => {
    expect(AppConfig.networks[0]!.url).toBe(AppConfig.rpcUrl)
    expect(AppConfig.rpcBackups).toContain('https://api.devnet.solana.com')
    expect(AppConfig.rpcBackups).toContain(AppConfig.rateUrl.replace(/\/api\/rate\/?$/, '/api/rpc'))
    expect(AppConfig.rpcBackups.every((url) => url.startsWith('https://'))).toBe(true)
  })
})
