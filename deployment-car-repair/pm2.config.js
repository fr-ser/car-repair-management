// Outside the app folders, which every deployment swaps (see "Data folder" in README.md).
// Keep the paths in step with prepare-data.sh, fail2ban/jail.local and both Makefiles.
const dataFolder = `${process.env.HOME}/apps/data/car-repair`;
const logFile = `${dataFolder}/logs/app.log`;

module.exports = {
  apps: [
    {
      interpreter: '/home/pi/.nvm/versions/node/v22.22.2/bin/node',
      name: 'car-repair',
      script: './dist/main.js',
      cwd: '../car-repair/',
      // longer than SHUTDOWN_TIMEOUT in backend/src/common/shutdown.ts, in which the app finishes its requests
      kill_timeout: 15_000,
      error_file: logFile,
      out_file: logFile,
      // these take precedence over the .env file
      env: {
        CONFIG_PATH: `${dataFolder}/.env`,
        DATABASE_URL: `file:${dataFolder}/production.db`,
        LOG_FILE_PATH: logFile,
      },
    },
  ],
};
