// Learn more https://docs.expo.io/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');
const { withNativewind } = require('nativewind/metro');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Add .db files as asset extensions so they can be bundled and accessed via expo-asset
config.resolver.assetExts.push('db');

module.exports = withNativewind(config);
