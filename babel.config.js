module.exports = function (api) {
  api.cache(true);
  return {
    // Плагины expo-secure-store и expo-file-system настраиваются через app.json
    // (config plugins), а не в babel — здесь их указывать нельзя.
    presets: ['babel-preset-expo'],
  };
};
