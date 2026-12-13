// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    // Health data is saved encrypted: everything goes through src/lib/encrypted-storage.ts (GDPR Art. 32).
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/lib/encrypted-storage.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@react-native-async-storage/async-storage',
              message: 'Save data with EncryptedStorage from @/lib/encrypted-storage, never AsyncStorage directly.',
            },
          ],
        },
      ],
    },
  },
]);
