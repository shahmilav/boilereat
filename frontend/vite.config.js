import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Scanner } from '@tailwindcss/oxide'
import adapter from '@sveltejs/adapter-netlify'
import tailwindcss from '@tailwindcss/vite'
import { sveltekit } from '@sveltejs/kit/vite'
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'

const root = path.dirname(fileURLToPath(import.meta.url))

// The Tailwind scanner skips this folder until it is a git repo.
function svelteClassSource() {
  return {
    name: 'svelte-class-source',
    enforce: 'pre',
    transform(code, id) {
      if (path.basename(id.split('?')[0]) !== 'app.css') return
      const scanner = new Scanner({ sources: [] })
      const candidates = new Set()
      for (const file of svelteFiles(path.join(root, 'src'))) {
        for (const { candidate } of scanner.getCandidatesWithPositions({ file, extension: 'svelte' })) {
          if (/[\s"'\\]/.test(candidate)) continue
          candidates.add(candidate)
        }
      }
      return {
        code: `@source inline("${[...candidates].join(' ')}");\n${code}`,
        map: null,
      }
    },
  }
}

function svelteFiles(dir) {
  const files = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...svelteFiles(full))
    else if (entry.name.endsWith('.svelte')) files.push(full)
  }
  return files
}

export default defineConfig({
  plugins: [
    svelteClassSource(),
    tailwindcss(),
    sveltekit({
      adapter: adapter(),
      preprocess: vitePreprocess(),
    }),
  ],
  server: {
    host: '127.0.0.1',
    port: 5050,
    strictPort: true,
  },
})
