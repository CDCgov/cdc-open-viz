import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

// For multi-page setup, we need custom config instead of generateViteConfig
// since that's designed for single-entry library builds

export default defineConfig(({ mode }) => ({
  plugins: [react()],

  base: mode === 'production' ? '/TemplatePackage/contrib/widgets/openVizWrapper/dist/embed/' : '/',

  server: {
    port: 8080,
    proxy: {
      // Proxy /TemplatePackage requests to production cdc.gov
      // This allows loading main.js chunks in dev mode
      '/TemplatePackage': {
        target: 'https://www.cdc.gov',
        changeOrigin: true,
        secure: true
      }
    }
  },

  build: {
    ...(mode === 'production'
      ? {
          rollupOptions: {
            input: {
              embed: fileURLToPath(new URL('./index.html', import.meta.url)),
              helper: '@cdc/core/helpers/embed/embedHelper.js'
            },
            output: {
              entryFileNames: chunkInfo => {
                if (chunkInfo.name === 'helper') {
                  return 'embed-helper.js'
                }
                return '[name]-[hash].js'
              }
            }
          }
        }
      : {})
  }
}))
