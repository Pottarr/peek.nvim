import { Webview } from 'webview-bun';
import args from './args.ts';

const { url, theme, serverUrl } = args;

const webview = new Webview();

webview.title = 'Peek preview';
webview.bind('_log', console.log);
webview.init(`
  window.peek = {};
  window.peek.theme = "${theme}"
  window.peek.serverUrl = "${serverUrl}"
`);

webview.navigate(url!);
webview.run();

process.exit();
