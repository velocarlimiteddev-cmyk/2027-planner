import type { NextConfig } from 'next';
const config: NextConfig = { output: 'standalone', rewrites: async () => ({ beforeFiles: [{ source: '/@:username', destination: '/u/:username' }], afterFiles: [], fallback: [] }) };
export default config;
