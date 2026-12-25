// Playwright configuration for the core-feature browser suite.
// Runs the built app (npm run build first) through `vite preview`, so the suite
// exercises the same bundle the site deploys, worker and all.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  // the heaviest SwiftShader screenshots take about 100 s alone and cross two minutes
  // while four workers share a slower CPU, so keep a margin for the whole suite
  timeout: 180_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  // the shape tests build whole lamps in SwiftShader, so keep the parallel load modest:
  // eight workers pushed the heaviest lamp test past its two-minute timeout on a shared CPU
  workers: 4,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 1280, height: 900 },
  },
  // The regular script selects only Chromium's full suite. The smoke script selects
  // the other projects, and engine-specific launch options stay inside each project.
  projects: [
    {
      name: 'chromium',
      testIgnore: '**/browser-smoke.spec.ts',
      use: {
        browserName: 'chromium',
        launchOptions: {
          // no GPU in CI or in a container: draw WebGL through SwiftShader everywhere,
          // so results are the same on a developer's machine and on a runner
          // E2E_GPU (npm run test:e2e:gpu) draws on the Linux machine's graphics card instead
          args: process.env.E2E_GPU
            ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist']
            : [
                '--use-gl=angle',
                '--use-angle=swiftshader',
                '--enable-unsafe-swiftshader',
                // smoothing edges in software makes a frame with photos take seconds, not a fraction
                '--webgl-antialiasing-mode=none',
              ],
        },
      },
    },
    {
      name: 'firefox-smoke',
      testMatch: '**/browser-smoke.spec.ts',
      use: { browserName: 'firefox' },
    },
    {
      name: 'webkit-smoke',
      testMatch: '**/browser-smoke.spec.ts',
      use: { browserName: 'webkit' },
    },
  ],
  // the preview server is managed outside the suite in CDP mode (it serves on the port
  // the emulator's reverse tunnel points at, not this one)
  webServer: process.env.E2E_CDP_ENDPOINT
    ? undefined
    : {
        command: 'npm run preview -- --port 4173 --strictPort',
        url: 'http://localhost:4173',
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
      },
});
