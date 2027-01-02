import { defineConfig } from '@playwright/test';
import library from './playwright.library.config.mjs';

// The fixture server has one synthetic owner. Keep the engines serial and
// give each test its own browser context and restored library.
const baseURL='http://localhost:47311';
export default defineConfig({
  ...library,
  use: { ...library.use, baseURL },
  webServer: { ...library.webServer, command:'node scripts/library-test-server.mjs --engines', url:baseURL+'/admin/library' },
  testMatch: /(?:fresh-install|09-release-layouts|10-collection-flow|11-phone-home|12-phone-tools|13-launch|14-week|15-harbor)\.spec\.mjs$/,
  projects: ['chromium','firefox','webkit'].map(browserName => ({
    name: browserName, use: { browserName },
  })),
});
