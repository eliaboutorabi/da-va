import { defineConfig } from '@playwright/test';

export default defineConfig({
	// Run WebGL in full Chromium so it can use the host GPU. Simultaneous
	// arenas compete for frame time, especially on software renderers.
	use: { channel: 'chromium' },
	workers: 1,
	webServer: { command: 'npm run build && npm run preview', port: 4173 },
	testMatch: '**/*.e2e.{ts,js}'
});
