import { defineConfig } from 'wxt';
import preact from '@preact/preset-vite';

export default defineConfig({
  vite: () => ({ plugins: [preact()] }),
  manifest: {
    name: 'LinkedIn Cockpit',
    description: 'Hide ads and other posts you do not want in your LinkedIn feed, or show only the posts that offer a job. Works on your device.',
    permissions: ['storage'],
    minimum_chrome_version: '123',
    action: { default_title: 'Open LinkedIn Cockpit' },
  },
});
