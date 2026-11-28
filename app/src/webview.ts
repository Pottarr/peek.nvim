import { writeSync } from 'node:fs';
import { Webview } from 'webview-bun';
import args from './args.ts';
import navigation from './navigation.js' with { type: 'text' };

const { url, theme, serverUrl, role = 'main' } = args;

const webview = new Webview();

// Only the main window keeps the 'Peek preview' title that window-manager rules match.
webview.title = role === 'main' ? 'Peek preview' : 'Peek link';

// stdout carries requests to the server, so page logging goes to stderr.
webview.bind('_log', console.error);

// Bound callbacks run while run() blocks the event loop, so this has to be synchronous:
// one JSON line on stdout, which the server reads and turns into a new window.
webview.bind('peekOpenWindow', (href: string) => {
  writeSync(1, JSON.stringify({ action: 'open-window', url: String(href) }) + '\n');
  return null;
});

webview.init(`
  window.peek = ${JSON.stringify({ theme, serverUrl, role })};
  ${navigation}
`);

webview.navigate(url!);
webview.run();

process.exit();
