import { parseArgs } from 'https://deno.land/std@0.217.0/cli/parse_args.ts';
import { dirname, fromFileUrl, join, normalize } from 'https://deno.land/std@0.217.0/path/mod.ts';
import { open } from 'https://deno.land/x/open@v0.0.6/index.ts';
import { readChunks } from './read.ts';
import log from './log.ts';
import { render } from './markdownit.ts';

const __args = parseArgs(Deno.args);
const __dirname = dirname(new URL(import.meta.url).pathname);

const DENO_ENV = Deno.env.get('DENO_ENV');

const logger = log.setupLogger();
const version = Deno.version;

logger.info(`DENO_ENV: ${DENO_ENV}`, ...Deno.args);
logger.info(`deno: ${version.deno} v8: ${version.v8} typescript: ${version.typescript}`);

async function init(socket: WebSocket) {
  if (DENO_ENV === 'development') {
    return void (await import(join(__dirname, 'ipc_dev.ts'))).default(socket);
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  const generator = readChunks(Deno.stdin);

  try {
    for await (const chunk of generator) {
      const action = decoder.decode(chunk.buffer);

      switch (action) {
        case 'show': {
          const content = decoder.decode((await generator.next()).value!);

          socket.send(encoder.encode(JSON.stringify({
            action: 'show',
            html: render(content),
            lcount: (content.match(/(?:\r?\n)/g) || []).length + 1,
          })));

          break;
        }
        case 'scroll': {
          socket.send(encoder.encode(JSON.stringify({
            action,
            line: decoder.decode((await generator.next()).value!),
          })));
          break;
        }
        case 'base': {
          socket.send(encoder.encode(JSON.stringify({
            action,
            base: normalize(decoder.decode((await generator.next()).value!) + '/'),
          })));
          break;
        }
        case 'title': {
          socket.send(encoder.encode(JSON.stringify({
            action,
            title: decoder.decode((await generator.next()).value!),
          })));
          break;
        }
        default: {
          break;
        }
      }
    }
  } catch (e) {
    if (e.name !== 'InvalidStateError') throw e;
  }
}

(() => {
  const app = __args['app'] ? JSON.parse(__args['app']) : 'webview';

  async function findFile(url: string) {
    const path = new URL(url).pathname.replace(/^\//, '') || 'index.html';

    for (const base of [Deno.mainModule, 'file:']) {
      try {
        return await Deno.open(new URL(path, base));
      } catch (_) { /**/ }
    }
  }

  function getContentType(pathname: string): string {
    if (pathname.endsWith('.html') || pathname === '/') return 'text/html; charset=utf-8';
    if (pathname.endsWith('.css')) return 'text/css; charset=utf-8';
    if (pathname.endsWith('.js') || pathname.endsWith('.mjs')) return 'application/javascript; charset=utf-8';
    if (pathname.endsWith('.woff2')) return 'font/woff2';
    if (pathname.endsWith('.svg')) return 'image/svg+xml';
    return 'application/octet-stream';
  }

  async function openBrowser(targetUrl: string, app: any) {
    if (app === 'browser' || app === 'webview') {
      return await open(targetUrl);
    }

    const appArray = [app].flat();
    const cmdName = appArray[0];
    let cmdArgs = appArray.slice(1);
    const hasEquals = cmdArgs.some((arg) => arg.endsWith('='));

    if (hasEquals) {
      cmdArgs = cmdArgs.map((arg) => arg.endsWith('=') ? arg + targetUrl : arg);
      const process = new Deno.Command(cmdName, {
        args: cmdArgs,
        stdin: 'null',
        stdout: 'null',
        stderr: 'null',
      });
      process.spawn();
      return;
    }

    return await open(targetUrl, { app });
  }

  const onListenWebview: Deno.ServeOptions['onListen'] = ({ hostname, port }) => {
    const serverUrl = `${hostname.replace('0.0.0.0', 'localhost')}:${port}`;
    logger.info(`listening on ${serverUrl}`);
    const webview = new Deno.Command('deno', {
      cwd: dirname(fromFileUrl(Deno.mainModule)),
      args: [
        'run',
        '--quiet',
        '--allow-read',
        '--allow-write',
        '--allow-env',
        '--allow-net',
        '--allow-ffi',
        '--unstable',
        '--no-check',
        'webview.js',
        `--url=http://${serverUrl}/`,
        `--theme=${__args['theme']}`,
        `--serverUrl=${serverUrl}`,
      ],
      stdin: 'null',
    });

    webview.output().then((status) => {
      logger.info(`webview closed, code: ${status.code}`);
      Deno.exit();
    });
  };

  const onListenBrowser: Deno.ServeOptions['onListen'] = ({ hostname, port }) => {
    const serverUrl = `${hostname.replace('0.0.0.0', 'localhost')}:${port}`;
    logger.info(`listening on ${serverUrl}`);
    const url = new URL(`http://${serverUrl}`);
    const searchParams = new URLSearchParams({ theme: __args.theme });
    url.search = searchParams.toString();

    openBrowser(url.href, app)
      .catch((e) => {
        Deno.stderr.writeSync(new TextEncoder().encode(`${[app].flat().join(' ')}: ${e.message}`));
        Deno.exit();
      });
  };

  let timeout: number;

  Deno.serve({
    port: 0,
    onListen: app === 'webview' ? onListenWebview : onListenBrowser,
  }, async (request) => {
    const upgrade = request.headers.get('upgrade') || '';

    if (upgrade.toLowerCase() !== 'websocket') {
      const file = await findFile(request.url);
      if (!file) return new Response('Not Found', { status: 404 });
      const pathname = new URL(request.url).pathname;
      return new Response(file.readable, {
        status: 200,
        headers: {
          'content-type': getContentType(pathname),
        },
      });
    }

    clearTimeout(timeout);

    const { socket, response } = Deno.upgradeWebSocket(request);

    socket.onopen = () => {
      init(socket);
    };

    socket.onmessage = async (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.action === 'open-link') {
          const href = data.href;
          if (data.isLocal) {
            const urlObj = new URL(href);
            let targetPath = decodeURIComponent(urlObj.pathname);
            if (Deno.build.os === 'windows' && targetPath.startsWith('/')) {
              targetPath = targetPath.slice(1);
            }
            try {
              const stat = await Deno.stat(targetPath);
              if (!stat.isDirectory) {
                targetPath = dirname(targetPath);
              }
            } catch (_) {
              try {
                targetPath = dirname(targetPath);
              } catch (_) {}
            }
            logger.info(`Opening local directory in file explorer: ${targetPath}`);
            await open(targetPath);
          } else {
            logger.info(`Opening external URL: ${href}`);
            await openBrowser(href, app);
          }
        }
      } catch (err) {
        logger.error(`Error handling socket message: ${err}`);
      }
    };

    socket.onclose = () => {
      if (app !== 'webview') {
        timeout = setTimeout(() => {
          Deno.exit();
        }, 2000);
      }
    };

    return response;
  });
})();

const win_signals = ['SIGINT', 'SIGBREAK'] as const;
const unix_signals = ['SIGINT', 'SIGUSR2', 'SIGTERM', 'SIGPIPE', 'SIGHUP'] as const;
const signals = Deno.build.os === 'windows' ? win_signals : unix_signals;

for (const signal of signals) {
  Deno.addSignalListener(signal, () => {
    logger.info('SIGNAL:', signal);
    Deno.exit();
  });
}
