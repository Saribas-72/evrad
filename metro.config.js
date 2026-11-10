// Web'de veritabanı sql.js (WebAssembly) ile çalışıyor: .wasm dosyasını varlık olarak tanı.
// sql.js içindeki node:fs / node:crypto yalnızca Node.js ortamında kullanılıyor; tarayıcı paketinde boş modüle yönlendir.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('wasm');

const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && moduleName.startsWith('node:') && context.originModulePath.includes('sql.js')) {
    return { type: 'empty' };
  }
  return (defaultResolve ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
