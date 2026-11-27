import { appendFileSync, renameSync, statSync } from 'node:fs';
import { join, normalize } from 'node:path';
import args from './args.ts';

const MAX_BYTES = 1_000_000;

const logfile = args.logfile ? normalize(args.logfile) : join(import.meta.dir, '../../peek.log');

function format(levelName: string, msg: string, args: unknown[]) {
  const timestamp = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
    fractionalSecondDigits: 3,
  });

  const pid = process.pid.toString().padEnd(8, ' ');

  return `${levelName.padEnd(9, ' ')} ${pid} ${timestamp}  ${msg} ${args.join(' ')}\n`;
}

// Same rotation as std/log's RotatingFileHandler with maxBackupCount 1:
// once the file would exceed MAX_BYTES it becomes peek.log.1.
function write(levelName: string, msg: string, args: unknown[]) {
  const line = format(levelName, msg, args);
  try {
    const size = statSync(logfile, { throwIfNoEntry: false })?.size ?? 0;
    if (size + Buffer.byteLength(line) > MAX_BYTES) renameSync(logfile, `${logfile}.1`);
    appendFileSync(logfile, line);
  } catch { /* logging must never take the server down */ }
}

const logger = {
  info: (msg: string, ...args: unknown[]) => write('INFO', msg, args),
  error: (msg: string, ...args: unknown[]) => write('ERROR', msg, args),
};

function setupLogger() {
  return logger;
}

function get() {
  return logger;
}

export default { setupLogger, get };
