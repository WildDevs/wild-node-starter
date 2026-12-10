/**
 * PM2 configuration for the compiled server. Docker Compose remains the
 * alternative deployment path; both use the same graceful shutdown in
 * src/server.ts.
 *
 * Usage:
 *   npm run build && pm2 start ecosystem.config.cjs --env production
 */
const pkg = require('./package.json');

module.exports = {
  apps: [
    {
      name: process.env.PM2_APP_NAME || pkg.name,
      script: 'dist/server.js',
      cwd: __dirname,
      instances: Number(process.env.WEB_CONCURRENCY || 1),
      exec_mode: 'cluster',
      autorestart: true,
      max_memory_restart: process.env.PM2_MAX_MEMORY || '512M',
      kill_timeout: 10000,
      listen_timeout: 10000,
      time: true,
      merge_logs: true,
      env: {
        NODE_ENV: 'development',
      },
      env_production: {
        NODE_ENV: 'production',
      },
    },
  ],
};
