import { getInjectConfig } from './util.ts';

// mermaid is loaded globally by a <script> tag in index.html; only these two calls are used.
declare const mermaid: {
  initialize(config: object): void;
  render(id: string, definition: string): Promise<{ svg: string }>;
};

function init() {
  const peek = getInjectConfig();

  mermaid.initialize({
    startOnLoad: false,
    theme: peek?.theme === 'light' ? 'neutral' : 'dark',
    flowchart: {
      htmlLabels: false,
    },
  });
}

async function render(id: string, definition: string) {
  try {
    const res = await mermaid.render(id, definition);
    return res.svg;
  } catch (err) {
    console.error('Mermaid render error:', err);
  }
}

export default { init, render };
