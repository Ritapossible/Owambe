const { getDefaultConfig } = require('expo/metro-config')
const path = require('path')

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname)

// Cache transforms per project; the machine-wide Metro cache can serve stale transforms from other projects.
config.cacheStores = ({ FileStore }) => [
  new FileStore({ root: path.join(__dirname, 'node_modules', '.cache', 'metro') }),
]

// The pouch logic lives in ../core as TypeScript source. Metro has to watch that folder, and every
// package core imports (@solana/kit and friends) must resolve from this app's node_modules, so the
// bundle holds one copy of each library and not a second one from the repo root.
const coreDir = path.resolve(__dirname, '../core')
config.watchFolders = [coreDir]
const appEntry = path.join(__dirname, 'index.js')
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const fromCore = context.originModulePath.startsWith(coreDir + path.sep)
  if (fromCore && !moduleName.startsWith('.') && !path.isAbsolute(moduleName)) {
    return context.resolveRequest({ ...context, originModulePath: appEntry }, moduleName, platform)
  }
  return context.resolveRequest(context, moduleName, platform)
}

module.exports = config
