// Outside the app folders, which every deployment swaps, because fail2ban watches this file (see "fail2ban" in README.md).
// Keep the path in step with prepare-log.sh, fail2ban/jail.local and the Makefile in the root of the repository.
const logFile = `${process.env.HOME}/apps/logs/car-repair/app.log`;

module.exports = {
  apps: [
    {
      interpreter: '/home/pi/.nvm/versions/node/v22.22.2/bin/node',
      name: 'car-repair',
      script: './dist/main.js',
      cwd: '../car-repair/',
      error_file: logFile,
      out_file: logFile,
      // the app shows and rotates the log; this takes precedence over the .env file
      env: { LOG_FILE_PATH: logFile },
    },
  ],
};
