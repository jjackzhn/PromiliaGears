import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// Production-only meta CSP.  GitHub Pages cannot set response headers, so the
// policy is injected into the built index.html.  Inline styles are required by
// React style attributes; scripts, workers, images and data are same-origin.
const PRODUCTION_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

function productionCspPlugin(): Plugin {
  return {
    name: 'promilia-production-csp',
    apply: 'build',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const tag = `<meta http-equiv="Content-Security-Policy" content="${PRODUCTION_CSP}" />`
        if (!/<head(?:\s[^>]*)?>/i.test(html)) return html
        return html.replace(/<head(?:\s[^>]*)?>/i, (match) => `${match}\n    ${tag}`)
      },
    },
  }
}

export default defineConfig({
  plugins: [react(), productionCspPlugin()],
  base: process.env.GITHUB_PAGES ? '/PromiliaGears/' : '/',
  build: {
    target: 'es2022',
  },
})
