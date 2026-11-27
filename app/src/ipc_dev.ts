import { normalize } from 'node:path';
import { render } from './markdownit.ts';

type Broadcast = (action: string, payload: Record<string, unknown>) => void;

// Development input: one `action:arg` command per line on stdin, e.g. `show:/path/to/file.md`.
export default async function (broadcast: Broadcast) {
  for await (const line of console) {
    const [action, ...args] = line.split(':');

    switch (action) {
      case 'show':
        try {
          const content = await Bun.file(args[0]).text();
          broadcast(action, {
            html: render(content),
            lcount: (content.match(/(?:\r?\n)/g) || []).length + 1,
          });
        } catch (e) {
          console.error(e);
        }
        break;
      case 'scroll': {
        broadcast(action, { line: args[0] });
        break;
      }
      case 'base': {
        broadcast(action, { base: normalize(args[0] + '/') });
        break;
      }
      default:
        break;
    }
  }
}
