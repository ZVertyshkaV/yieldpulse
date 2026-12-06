module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      ['expo-secure-store', { 'android.migrations': true }],
      'expo-file-system',
    ],
  };
};
