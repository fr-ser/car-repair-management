/** The older part of the log, which LogRotationService moves out of the log file */
export function getRotatedLogPath(logFilePath: string): string {
  return `${logFilePath}.1`;
}
