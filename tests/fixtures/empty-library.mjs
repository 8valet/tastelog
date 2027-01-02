import { test, expect } from '@playwright/test';
import { emptyState } from '../../lib/library/model.ts';

// Use a dedicated session so signing out, closing the page or intercepting its
// requests cannot prevent cleanup. Only the local fixture server is allowed.
export const emptyLibraryTest = test.extend({
  isolatedLibrary: [async ({ playwright, baseURL }, runTest) => {
    expect(['http://localhost:3211','http://localhost:47311']).toContain(baseURL);
    const api = await playwright.request.newContext({
      baseURL, extraHTTPHeaders: { Origin: baseURL },
    });
    const read = async () => {
      const response = await api.get('/api/library');
      expect(response.ok()).toBe(true);
      const snapshot = await response.json();
      expect(snapshot.owner).toBe(true);
      return snapshot;
    };
    const restore = async (state, revision) => {
      const response = await api.post('/api/library', {
        data: { revision, requestId: crypto.randomUUID(), command: { op: 'restore', state } },
      });
      expect(response.status()).toBe(200);
    };
    try {
      const auth = await api.post('/api/library/auth', {
        data: { email: 'owner@library.test', password: 'library-test-password' },
      });
      expect(auth.ok()).toBe(true);
      const before = await read();
      const blank = emptyState();
      if (before.revision !== 0) await restore(blank, before.revision);
      try {
        await runTest();
      } finally {
        const after = await read();
        if (after.revision !== before.revision) await restore(before.state, after.revision);
      }
    } finally {
      await api.dispose();
    }
  }, { auto: true }],
});
