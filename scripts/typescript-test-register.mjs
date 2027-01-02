import { register } from 'node:module';

// Test commands and the optional populated trial share the same TypeScript model.
// Keep this loader out of the application server.
register(new URL('./typescript-test-loader.mjs', import.meta.url));
