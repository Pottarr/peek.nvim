import { writeSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { dirname, join, normalize } from 'node:path';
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

const sockets = new Set<ServerWebSocket<undefined>>();
const windows = new Set<Subprocess>();

// Latest message per action. Replayed to every socket that connects, so a page that
// reloads or navigates back to the preview gets the current content and position.
const state = new Map<string, Uint8Array>();

function broadcast(action: string, payload: Record<string, unknown>) {
  const message = encoder.encode(JSON.stringify({ action, ...payload }));
  state.set(action, message);
  for (const socket of sockets) socket.send(message);
}

function shutdown() {
  for (const child of windows) child.kill();
  process.exit();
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
      try {
        if (!(await stat(targetPath)).isDirectory()) {
          targetPath = dirname(targetPath);
        }
      } catch {
        targetPath = dirname(targetPath);
      }
      logger.info(`Opening local directory in file explorer: ${targetPath}`);
      await open(targetPath);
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
    stdout: 'ignore',
    // Never let GTK warnings reach Neovim: app.lua treats any stderr as a fatal error.
    stderr: 'pipe',
  });

  windows.add(child);

  new Response(child.stderr).text().then((text) => {
    if (text.trim()) logger.info(`webview stderr: ${text.trim()}`);
  });

  child.exited.then((code) => {
    windows.delete(child);
    logger.info(`webview closed, code: ${code}`);
    if (role === 'main') shutdown();
  });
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
