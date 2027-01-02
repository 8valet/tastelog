import { defineConfig } from '@playwright/test';

// Exercise the real production worker with a disposable loopback database.
// Keep this separate from Next dev, which must never register a worker.
const baseURL = 'http://localhost:47431';
export default defineConfig({
  testDir: './tests/library-pwa', workers:1, reporter:'list', timeout:60000,
  use:{baseURL,viewport:{width:390,height:844},hasTouch:true,actionTimeout:8000},
  webServer:{
    command:'node scripts/library-test-server.mjs --beta-local --samples',
    env:{TASTELOG_TRIAL_PORT:'47431'}, url:baseURL+'/api/health',
    reuseExistingServer:false, timeout:180000,
  },
});
