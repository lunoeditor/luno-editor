/// <reference types="node" />
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { baseURL: 'http://localhost:5190', trace: 'retain-on-failure' },
  // The test page is built first: a dev server compiling on demand made page loads time out.
  webServer: [
    {
      command: 'npx vite build e2e --outDir ../dist-e2e --emptyOutDir && npx vite preview e2e --outDir ../dist-e2e --port 5190 --strictPort',
      url: 'http://localhost:5190',
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    {
      // The documentation site, as it is deployed.
      command: 'npm run build:demo && npx vite preview demo --outDir ../dist-demo --port 5191 --strictPort',
      url: 'http://localhost:5191',
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    { name: 'firefox', use: devices['Desktop Firefox'] },
    { name: 'webkit', use: devices['Desktop Safari'] },
    { name: 'android', use: devices['Pixel 7'] },
    { name: 'iphone', use: devices['iPhone 15'] },
  ],
});
