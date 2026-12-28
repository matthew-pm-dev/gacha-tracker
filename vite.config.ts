import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { testWorkers } from './scripts/dev/busy.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Relative asset paths so the build works under GitHub Pages' /<repo>/ path.
  base: './',
  // Only the app's own tests, not scripts in git-ignored folders.
  // Fewer at once while a game is open on this computer (scripts/dev/busy.ts). Not looked up for the site itself.
  test: { include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'], maxWorkers: process.env.VITEST ? testWorkers() : undefined },
})
