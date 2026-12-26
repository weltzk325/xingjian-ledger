import { defineConfig } from '@playwright/test'
export default defineConfig({
  testMatch: '**/*.spec.ts',
  timeout: 15000,
  expect: { timeout: 3500 },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4182 --strictPort --bypass-lock',
    url: 'http://127.0.0.1:4182',
  },
  use: {
    baseURL: 'http://127.0.0.1:4182',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
    contextOptions: { reducedMotion: 'reduce' },
    // 默认当作已看过新手引导，引导本身在 guide.spec.ts 里单独测
    storageState: {
      cookies: [],
      origins: [
        { origin: 'http://127.0.0.1:4182', localStorage: [{ name: 'yl-guide', value: '1' }] },
      ],
    },
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
})
