/** The older part of the log, which LogRotationService moves out of the log file */
export function getRotatedLogPath(logFilePath: string): string {
  return `${logFilePath}.1`;
}

/** The errors older than the rotated log, which LogRotationService keeps when it replaces that log */
export function getOldErrorsPath(logFilePath: string): string {
  return `${logFilePath}.errors`;
}
