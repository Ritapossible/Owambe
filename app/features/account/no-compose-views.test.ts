import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * The Seeker Connect SDK's <SeekerConnectButton> is a Jetpack Compose view. Under the new
 * architecture React Native measures it before it is attached to a window, and the app crashes on
 * launch ("Cannot locate windowRecomposer"). The app draws its own connect button instead.
 */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (name === 'node_modules' || name.startsWith('.') || name === 'android') return []
    if (statSync(path).isDirectory()) return sources(path)
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : []
  })
}

describe('native Compose views', () => {
  it('are never rendered: the SDK button crashes the app on Android', () => {
    const root = join(__dirname, '..', '..')
    const offenders = ['app', 'components', 'features']
      .flatMap((d) => sources(join(root, d)))
      .filter((file) =>
        /import[^;]*\bSeekerConnectButton\b|<SeekerConnectButton\b/.test(
          readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''),
        ),
      )
    expect(offenders).toEqual([])
  })
})
