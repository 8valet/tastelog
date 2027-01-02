import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir:'tests/library-tour',workers:1,retries:0,reporter:'list',timeout:45000,
  outputDir:'work/tour-tests',
  use:{actionTimeout:5000,screenshot:'only-on-failure'},
  projects:['chromium','firefox','webkit'].map(browserName=>({name:browserName,use:{browserName}}))
});
