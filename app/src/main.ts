import { writeSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join, normalize } from 'node:path';
import type { ServerWebSocket, Subprocess } from 'bun';
import open from 'open';
import args from './args.ts';
import { readChunks } from './read.ts';
import log from './log.ts';
import { render } from './markdownit.ts';

const PEEK_ENV = process.env.PEEK_ENV;
const PUBLIC_DIR = join(import.meta.dir, '../../public');
const isWindows = process.platform === 'win32';

const logger = log.setupLogger();

logger.info(`PEEK_ENV: ${PEEK_ENV}`, ...Bun.argv.slice(2));
logger.info(`bun: ${Bun.version} revision: ${Bun.revision}`);

const app: string | string[] = args.app ? JSON.parse(args.app) : 'webview';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const MAX_EXTRA_WINDOWS = 10;

const sockets = new Set<ServerWebSocket<undefined>>();
const windows = new Map<Subprocess, 'main' | 'extra'>();

// Latest message per action. Replayed to every socket that connects, so a page that
// reloads or navigates back to the preview gets the current content and position.
const state = new Map<string, Uint8Array>();

function broadcast(action: string, payload: Record<string, unknown>) {
  const message = encoder.encode(JSON.stringify({ action, ...payload }));
  state.set(action, message);
  for (const socket of sockets) socket.send(message);
}

function shutdown() {
  for (const child of windows.keys()) child.kill();
  process.exit();
}

async function readLines(stream: ReadableStream<Uint8Array>, onLine: (line: string) => void) {
  const streamDecoder = new TextDecoder();
  let pending = '';

  for await (const chunk of stream) {
    pending += streamDecoder.decode(chunk, { stream: true });
    const lines = pending.split('\n');
    pending = lines.pop()!;
    lines.forEach(onLine);
  }
}

async function readStdin() {
  const generator = readChunks(Bun.stdin.stream());
  const next = async () => decoder.decode((await generator.next()).value!);

  try {
    for await (const chunk of generator) {
      const action = decoder.decode(chunk);

      switch (action) {
        case 'show': {
          const content = await next();
          broadcast(action, {
            html: render(content),
            lcount: (content.match(/(?:\r?\n)/g) || []).length + 1,
          });
          break;
        }
        case 'scroll': {
          broadcast(action, { line: await next() });
          break;
        }
        case 'base': {
          broadcast(action, { base: normalize((await next()) + '/') });
          break;
        }
        case 'title': {
          broadcast(action, { title: await next() });
          break;
        }
        default: {
          break;
        }
      }
    }
  } catch (e) {
    if ((e as Error).message !== 'EOF') throw e;
  }

  logger.info('stdin closed');
  shutdown();
}

async function findFile(url: string) {
  let path: string;
  try {
    path = decodeURIComponent(new URL(url).pathname).replace(/^\//, '') || 'index.html';
  } catch {
    return;
  }

  // Bundled assets first, then the filesystem: the client's <base> points at the
  // buffer's directory, so relative images arrive here as absolute paths.
  for (const candidate of [join(PUBLIC_DIR, path), isWindows ? path : '/' + path]) {
    const file = Bun.file(candidate);
    if (await file.exists()) return file;
  }
}

async function openBrowser(targetUrl: string, app: string | string[]) {
  if (app === 'browser' || app === 'webview') {
    return void (await open(targetUrl));
  }

  const [name, ...cmdArgs] = [app].flat();
  const hasEquals = cmdArgs.some((arg) => arg.endsWith('='));

  if (hasEquals) {
    Bun.spawn([name, ...cmdArgs.map((arg) => arg.endsWith('=') ? arg + targetUrl : arg)], {
      stdin: 'ignore',
      stdout: 'ignore',
      stderr: 'ignore',
    });
    return;
  }

  await open(targetUrl, { app: { name, arguments: cmdArgs } });
}

// Same test as git: a NUL byte in the first 8000 bytes. Directories and missing files
// count as text, so Neovim opens them (a directory buffer, or a new file).
async function isBinary(path: string) {
  try {
    if ((await stat(path)).isDirectory()) return false;
    return (await Bun.file(path).slice(0, 8000).bytes()).includes(0);
  } catch {
    return false;
  }
}

async function onMessage(raw: string) {
  try {
    const data = JSON.parse(raw);
    if (data.action !== 'open-link') return;

    const href = data.href;
    if (data.isLocal) {
      let targetPath = decodeURIComponent(new URL(href).pathname);
      if (isWindows && targetPath.startsWith('/')) {
        targetPath = targetPath.slice(1);
      }
      if (await isBinary(targetPath)) {
        logger.info(`Opening local file with default app: ${targetPath}`);
        await open(targetPath);
      } else {
        logger.info(`Opening local path in Neovim: ${targetPath}`);
        // One JSON request per line, read by app.lua.
        writeSync(1, JSON.stringify({ action: 'open-file', path: targetPath }) + '\n');
      }
    } else {
      logger.info(`Opening external URL: ${href}`);
      await openBrowser(href, app);
    }
  } catch (err) {
    logger.error(`Error handling socket message: ${err}`);
  }
}

let timeout: ReturnType<typeof setTimeout> | undefined;

const server = Bun.serve({
  hostname: '127.0.0.1',
  port: 0,
  async fetch(request, server) {
    const host = `${server.hostname}:${server.port}`;

    // Reject DNS-rebinding requests and cross-site WebSocket connections.
    if (request.headers.get('host') !== host) {
      return new Response('Forbidden', { status: 403 });
    }

    if (request.headers.get('upgrade')?.toLowerCase() === 'websocket') {
      if (request.headers.get('origin') !== `http://${host}`) {
        return new Response('Forbidden', { status: 403 });
      }
      clearTimeout(timeout);
      return server.upgrade(request) ? undefined : new Response('Upgrade failed', { status: 400 });
    }

    const file = await findFile(request.url);
    if (!file) return new Response('Not Found', { status: 404 });
    return new Response(file);
  },
  websocket: {
    open(socket) {
      sockets.add(socket);
      for (const message of state.values()) socket.send(message);
    },
    message(_socket, message) {
      onMessage(String(message));
    },
    close(socket) {
      sockets.delete(socket);
      if (app !== 'webview' && sockets.size === 0) {
        timeout = setTimeout(shutdown, 2000);
      }
    },
  },
});

const serverUrl = `${server.hostname}:${server.port}`;
logger.info(`listening on ${serverUrl}`);

function spawnWindow(url: string, role: 'main' | 'extra') {
  const child = Bun.spawn([
    process.execPath,
    join(import.meta.dir, 'webview.ts'),
    `--url=${url}`,
    `--theme=${args.theme}`,
    `--serverUrl=${serverUrl}`,
    `--role=${role}`,
  ], {
    stdin: 'ignore',
    // One JSON request per line, see webview.ts.
    stdout: 'pipe',
    // Never let GTK warnings reach Neovim: app.lua treats any stderr as a fatal error.
    stderr: 'pipe',
  });

  windows.set(child, role);

  readLines(child.stdout, (line) => {
    try {
      const data = JSON.parse(line);
      if (data.action === 'open-window') requestWindow(String(data.url));
    } catch {
      logger.error(`Unexpected webview output: ${line}`);
    }
  });

  new Response(child.stderr).text().then((text) => {
    if (text.trim()) logger.info(`webview stderr: ${text.trim()}`);
  });

  child.exited.then((code) => {
    windows.delete(child);
    logger.info(`${role} webview closed, code: ${code}`);
    if (role === 'main') shutdown();
  });
}

let lastRequest = { url: '', at: 0 };

// Any site loaded in a window can call peekOpenWindow, so only open http(s) URLs,
// cap the number of link windows, and drop a repeat of the same URL within 500 ms.
function requestWindow(href: string) {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  const extras = [...windows.values()].filter((role) => role === 'extra').length;
  if (extras >= MAX_EXTRA_WINDOWS) {
    logger.info(`Not opening ${url.href}: ${MAX_EXTRA_WINDOWS} link windows already open`);
    return;
  }

  const now = Date.now();
  if (url.href === lastRequest.url && now - lastRequest.at < 500) return;
  lastRequest = { url: url.href, at: now };

  logger.info(`Opening link window: ${url.href}`);
  spawnWindow(url.href, 'extra');
}

if (app === 'webview') {
  spawnWindow(`http://${serverUrl}/`, 'main');
} else {
  const url = new URL(`http://${serverUrl}`);
  url.search = new URLSearchParams({ theme: String(args.theme) }).toString();

  openBrowser(url.href, app).catch((e) => {
    writeSync(2, `${[app].flat().join(' ')}: ${e.message}`);
    shutdown();
  });
}

if (PEEK_ENV === 'development') {
  (await import('./ipc_dev.ts')).default(broadcast);
} else {
  readStdin();
}

const win_signals = ['SIGINT', 'SIGBREAK'] as const;
const unix_signals = ['SIGINT', 'SIGUSR2', 'SIGTERM', 'SIGPIPE', 'SIGHUP'] as const;
const signals = isWindows ? win_signals : unix_signals;

for (const signal of signals) {
  process.on(signal, () => {
    logger.info('SIGNAL:', signal);
    shutdown();
  });
}
