import { parseArgs } from 'node:util';

interface Args {
  app?: string;
  theme?: string;
  logfile?: string;
  syntax?: boolean;
  url?: string;
  serverUrl?: string;
  role?: string;
}

const { values } = parseArgs({
  args: Bun.argv.slice(2),
  strict: false,
  allowPositionals: true,
  options: {
    app: { type: 'string' },
    theme: { type: 'string' },
    logfile: { type: 'string' },
    syntax: { type: 'boolean' },
    url: { type: 'string' },
    serverUrl: { type: 'string' },
    role: { type: 'string' },
  },
});

export default values as Args;
