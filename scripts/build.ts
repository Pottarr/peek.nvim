import { readdirSync, statSync } from 'node:fs';

const DEBUG = process.env.DEBUG;

function logPublicContent() {
  console.table(
    readdirSync('public').reduce((table, name) => {
      const { size, mtime } = statSync('public/' + name);

      table[name] = {
        size,
        modified: new Date(mtime).toLocaleTimeString('en-GB', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hourCycle: 'h23',
          fractionalSecondDigits: 3,
        }),
      };

      return table;
    }, {} as Record<string, { size: number; modified: string }>),
  );
}

async function bundleClient() {
  const result = await Bun.build({
    entrypoints: ['client/src/script.ts'],
    outdir: 'public',
    target: 'browser',
    naming: 'script.bundle.js',
  });

  if (!result.success) {
    throw new AggregateError(result.logs, 'Failed to bundle client/src/script.ts');
  }
}

// Bun.write creates missing parent directories (public/fonts).
async function download(src: string, out: string, transform?: (text: string) => string) {
  const res = await fetch(src);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${src}. ${res.status} ${res.statusText}`);
  }
  await Bun.write(out, transform ? transform(await res.text()) : await res.arrayBuffer());
}

if (DEBUG) {
  logPublicContent();
}

const result = await Promise.allSettled([
  bundleClient(),

  download(
    'https://cdnjs.cloudflare.com/ajax/libs/github-markdown-css/5.5.1/github-markdown.min.css',
    'public/github-markdown.min.css',
    (css) =>
      css
        .replace('@media (prefers-color-scheme:dark)', '[data-theme=dark]')
        .replace('@media (prefers-color-scheme:light)', '[data-theme=light]'),
  ),

  download(
    'https://cdn.jsdelivr.net/npm/mermaid@11.16.0/dist/mermaid.min.js',
    'public/mermaid.min.js',
  ),

  download(
    'https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css',
    'public/katex.min.css',
  ),

  ...[
    'KaTeX_AMS-Regular.woff2',
    'KaTeX_Caligraphic-Bold.woff2',
    'KaTeX_Caligraphic-Regular.woff2',
    'KaTeX_Fraktur-Bold.woff2',
    'KaTeX_Fraktur-Regular.woff2',
    'KaTeX_Main-Bold.woff2',
    'KaTeX_Main-BoldItalic.woff2',
    'KaTeX_Main-Italic.woff2',
    'KaTeX_Main-Regular.woff2',
    'KaTeX_Math-BoldItalic.woff2',
    'KaTeX_Math-Italic.woff2',
    'KaTeX_SansSerif-Bold.woff2',
    'KaTeX_SansSerif-Italic.woff2',
    'KaTeX_SansSerif-Regular.woff2',
    'KaTeX_Script-Regular.woff2',
    'KaTeX_Size1-Regular.woff2',
    'KaTeX_Size2-Regular.woff2',
    'KaTeX_Size3-Regular.woff2',
    'KaTeX_Size4-Regular.woff2',
    'KaTeX_Typewriter-Regular.woff2',
  ].map((font) =>
    download(
      `https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/fonts/${font}`,
      `public/fonts/${font}`,
    )
  ),
]);

const failures = result.filter((res) => res.status === 'rejected');
failures.forEach((res) => console.error(res.reason));

if (DEBUG) {
  logPublicContent();
}

// Fail the build (and lazy.nvim's build step) instead of leaving public/ half-populated.
if (failures.length > 0) {
  process.exit(1);
}
