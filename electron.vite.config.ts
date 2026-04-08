import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { resolve, dirname } from 'path'
import { copyFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'fs'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))

function copyDirRecursive(src: string, dest: string) {
  mkdirSync(dest, { recursive: true })
  for (const entry of readdirSync(src)) {
    const s = resolve(src, entry)
    const d = resolve(dest, entry)
    if (statSync(s).isDirectory()) {
      copyDirRecursive(s, d)
    } else {
      copyFileSync(s, d)
    }
  }
}

// Copy skills/ directory to out/main/skills/ after main bundle is built
function copySkillsPlugin() {
  return {
    name: 'copy-skills',
    closeBundle() {
      const src = resolve(__dirname, 'skills')
      const dest = resolve(__dirname, 'out/main/skills')
      if (!existsSync(src)) return
      copyDirRecursive(src, dest)
      console.info('[copy-skills] copied to out/main/skills/')
    },
  }
}

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin(), copySkillsPlugin()],
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
  },
  renderer: {
    root: 'src/renderer',
    build: {
      outDir: resolve(__dirname, 'dist/renderer'),
      rollupOptions: {
        input: resolve(__dirname, 'src/renderer/index.html'),
      },
    },
    plugins: [
      react(),
      tailwindcss(),
    ],
  },
})
