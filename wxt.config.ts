import { defineConfig } from 'wxt';
import preact from '@preact/preset-vite';

export default defineConfig({
  vite: () => ({ plugins: [preact()] }),
  manifest: {
    name: 'Feed Cockpit',
    description: 'Lists the job openings in your LinkedIn posts, and hides posts you do not want. Works on your device.',
    permissions: ['storage'],
    minimum_chrome_version: '123',
    action: { default_title: 'Open Feed Cockpit' },
  },
});
