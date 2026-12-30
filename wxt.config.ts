import { defineConfig } from 'wxt';
import preact from '@preact/preset-vite';

export default defineConfig({
  vite: () => ({ plugins: [preact()] }),
  manifest: {
    name: 'LinkedIn Cockpit',
    description: 'A control panel for your LinkedIn feed. Hide ads, recruiters and post types you do not want.',
    permissions: ['storage'],
    minimum_chrome_version: '123',
    action: { default_title: 'Open LinkedIn Cockpit' },
  },
});
