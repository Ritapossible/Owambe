import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { AppConfig } from './app-config'

describe('AppConfig RPC addresses', () => {
  it('tries devnet first and keeps backups, including the proxy relay on the rate host', () => {
    expect(AppConfig.networks[0]!.url).toBe(AppConfig.rpcUrl)
    expect(AppConfig.rpcBackups).toContain('https://api.devnet.solana.com')
    expect(AppConfig.rpcBackups).toContain(AppConfig.rateUrl.replace(/\/api\/rate\/?$/, '/api/rpc'))
    expect(AppConfig.rpcBackups.every((url) => url.startsWith('https://'))).toBe(true)
  })
})

describe('wallet identity', () => {
  it('names Owambe’s own https site with an icon path relative to it', () => {
    expect(AppConfig.identity.name).toBe('Owambe')
    expect(AppConfig.identity.uri).toBe(AppConfig.siteUrl)
    expect(new URL(AppConfig.identity.uri).protocol).toBe('https:')
    expect(AppConfig.identity.icon).toMatch(/^[\w.-]+\.png$/)
  })

  it('is backed by the site’s asset links for this app’s package', () => {
    const appJson = JSON.parse(readFileSync(join(__dirname, '../app.json'), 'utf8'))
    const links = JSON.parse(readFileSync(join(__dirname, '../../proxy/public/.well-known/assetlinks.json'), 'utf8'))
    expect(links[0].target.package_name).toBe(appJson.expo.android.package)
    expect(links[0].target.sha256_cert_fingerprints[0]).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/)
  })
})
