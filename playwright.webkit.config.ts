import { defineConfig, devices } from '@playwright/test'
import base from './playwright.config'
export default defineConfig({
 ...base,
 testIgnore: [],
 testMatch: '**/webkit.spec.ts',
  projects: [{name:'webkit-iphone',use:{...devices['iPhone 13'],browserName:'webkit'}}],
})
