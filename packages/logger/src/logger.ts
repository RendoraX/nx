type LogLevel = "info" | "warn" | "error" | "debug";

interface LogContext {
  requestId?: string;
  userId?: string;
  [key: string]: unknown;
}

const LEVELS: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const minLevel = () => LEVELS[(process.env.LOG_LEVEL as LogLevel) ?? "info"] ?? 20;

class Logger {
  private format(level: LogLevel, message: string, context?: LogContext) {
    return JSON.stringify({
      level,
      message,
      timestamp: new Date().toISOString(),
      ...context,
    });
  }

  info(message: string, context?: LogContext) {
    if (LEVELS.info < minLevel()) return;
    console.info(this.format("info", message, context));
  }

  warn(message: string, context?: LogContext) {
    if (LEVELS.warn < minLevel()) return;
    console.warn(this.format("warn", message, context));
  }

  error(message: string, context?: LogContext) {
    if (LEVELS.error < minLevel()) return;
    console.error(this.format("error", message, context));
  }

  debug(message: string, context?: LogContext) {
    if (LEVELS.debug < minLevel()) return;
    console.debug(this.format("debug", message, context));
  }
}

export const logger = new Logger();
export type { LogContext, LogLevel };
