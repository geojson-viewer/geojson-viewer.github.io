const baseURL = 'http://127.0.0.1:47834'
// Playwright 1.22 and 1.29 predate defineConfig.
export default {
  testDir: './tests',
  testMatch: '**/*.spec.mjs',
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  workers: 3,
  timeout: 30000,
  use: { baseURL, serviceWorkers: 'block', screenshot: 'only-on-failure' },
  projects: ['firefox', 'webkit', 'chromium'].map(browserName => ({
    name: browserName,
    use: { browserName },
  })),
  webServer: {
    command: 'node tools/serve.mjs',
    env: { PORT: '47834' },
    url: baseURL,
  },
}
