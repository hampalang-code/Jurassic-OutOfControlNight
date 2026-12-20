import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  server: {
    // LAN access: dev/preview bind all interfaces so phones on the same Wi-Fi
    // can open http://<this-machine-LAN-IP>:<port>/. Use the local-only scripts
    // (dev:local / preview:local) when loopback isolation is wanted.
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    // Trusted-LAN demo: allow access by LAN IP, hostname or mDNS name.
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    strictPort: true,
    allowedHosts: true,
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsInlineLimit: 0,
    sourcemap: false,
  },
  test: {
    environment: 'node',
    include: ['src/v2/**/*.test.ts', 'tests/v2/**/*.test.ts', 'src/audio/**/*.test.ts'],
  },
});
