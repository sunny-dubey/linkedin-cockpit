import { defineConfig } from '@playwright/test';
export default defineConfig({ testDir: '.', testMatch: 'pictures.ts', workers: 1 });
