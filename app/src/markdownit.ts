import { hashCode, uniqueIdGen } from './util.ts';
import { parseArgs } from 'https://deno.land/std@0.217.0/cli/parse_args.ts';
import { default as highlight } from 'https://cdn.skypack.dev/highlight.js@11.9.0';
// @deno-types="https://esm.sh/v135/@types/markdown-it@13.0.7/index.d.ts";
import MarkdownIt from 'https://esm.sh/markdown-it@14.0.0';
import { full as MarkdownItEmoji } from 'https://esm.sh/markdown-it-emoji@3.0.0';
import { default as MarkdownItFootnote } from 'https://esm.sh/markdown-it-footnote@4.0.0';
import { default as MarkdownItTaskLists } from 'https://esm.sh/markdown-it-task-lists@2.1.1';
import { default as MarkdownItTexmath } from 'https://esm.sh/markdown-it-texmath@1.0.0';
import Katex from 'https://esm.sh/katex@0.16.9';
import MarkdownItGitHubAlerts from 'https://esm.sh/markdown-it-github-alerts@1.0.1';
import { parse as parseYaml } from 'https://deno.land/std@0.217.0/yaml/parse.ts';

const __args = parseArgs(Deno.args);

const md = new MarkdownIt('default', {
  html: true,
  typographer: true,
  linkify: true,
  langPrefix: 'language-',
  highlight: __args['syntax'] && ((code, language) => {
    if (language && highlight.getLanguage(language)) {
      try {
        return highlight.highlight(code, { language }).value;
      } catch {
        return code;
      }
    }

    return '';
  }),
}).use(MarkdownItEmoji)
  .use(MarkdownItFootnote)
  .use(MarkdownItTaskLists, { enabled: false, label: true })
  .use(MarkdownItTexmath, {
    engine: Katex,
    delimiters: ['gitlab', 'dollars'],
    katexOptions: {
      macros: { '\\R': '\\mathbb{R}' },
      strict: false,
      throwOnError: false,
    },
  })
  .use(MarkdownItGitHubAlerts);

md.renderer.rules.link_open = (tokens, idx, options) => {
  const token = tokens[idx];
  const href = token.attrGet('href');

  if (href && href.startsWith('#')) {
    token.attrSet('onclick', `location.hash='${href}'`);
  }

  token.attrSet('href', 'javascript:return');

  return md.renderer.renderToken(tokens, idx, options);
};

md.renderer.rules.heading_open = (tokens, idx, options) => {
  tokens[idx].attrSet(
    'id',
    tokens[idx + 1].content
      .trim()
      .split(' ')
      .filter((a) => a)
      .join('-')
      .replace(/[^a-z0-9-]/gi, '')
      .toLowerCase(),
  );

  return md.renderer.renderToken(tokens, idx, options);
};

md.renderer.rules.math_block = (() => {
  const math_block = md.renderer.rules.math_block!;

  return (tokens, idx, options, env, self) => {
    return `
      <div
        data-line-begin="${tokens[idx].attrGet('data-line-begin')}"
      >
        ${math_block(tokens, idx, options, env, self)}
      </div>
    `;
  };
})();

md.renderer.rules.math_block_eqno = (() => {
  const math_block_eqno = md.renderer.rules.math_block_eqno!;

  return (tokens, idx, options, env, self) => {
    return `
      <div
        data-line-begin="${tokens[idx].attrGet('data-line-begin')}"
      >
        ${math_block_eqno(tokens, idx, options, env, self)}
      </div>
    `;
  };
})();

md.renderer.rules.fence = (() => {
  const fence = md.renderer.rules.fence!;
  const escapeHtml = md.utils.escapeHtml;
  const chartTypes = [
    'graph',
    'flowchart',
    'sequenceDiagram',
    'gantt',
    'classDiagram',
    'stateDiagram',
    'pie',
    'journey',
    'C4Context',
    'erDiagram',
    'requirementDiagram',
    'gitGraph',
    'mindmap',
    'timeline',
    'sankey',
    'packet',
    'kanban',
    'block',
    'architecture',
    'xychart',
  ];

  const regex = new RegExp(
    /^(?<frontmatter>---[\s\S]+---)?\s*(?<content>(?<charttype>graph|flowchart|sequenceDiagram|gantt|classDiagram|stateDiagram|pie|journey|C4Context|erDiagram|requirementDiagram|gitGraph|mindmap|timeline|sankey|packet|kanban|block|architecture|xychart)[\s\S]+)/,
  );

  return (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    const content = token.content.trim();
    const info = token.info.trim();

    let isMermaid = false;
    let definition = '';

    if (info === 'mermaid') {
      isMermaid = true;
      definition = content;
    } else if (chartTypes.includes(info)) {
      isMermaid = true;
      if (content.startsWith(info)) {
        definition = content;
      } else {
        definition = `${info}\n${content}`;
      }
    } else if (regex.test(content)) {
      isMermaid = true;
      const match = regex.exec(content);
      definition = match?.groups?.content || '';
    }

    if (isMermaid) {
      return `
        <div
          class="peek-mermaid-container"
          data-line-begin="${token.attrGet('data-line-begin')}"
        >
          <div
            id="graph-mermaid-${env.genId(hashCode(content))}"
            data-graph="mermaid"
            data-graph-definition="${escapeHtml(definition)}"
          >
            <div class="peek-loader"></div>
          </div>
        </div>
      `;
    }

    return fence(tokens, idx, options, env, self);
  };
})();

export function render(markdown: string) {
  let markdownContent = markdown;
  let frontMatterHtml = '';

  const frontMatterRegex = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
  const match = markdown.match(frontMatterRegex);
  if (match) {
    const yamlText = match[1];
    markdownContent = markdown.slice(match[0].length);
    try {
      const parsed = parseYaml(yamlText);
      if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
        const escapeHtml = md.utils.escapeHtml;
        const rows = Object.entries(parsed)
          .map(([key, val]) => {
            const displayVal = typeof val === 'object' ? JSON.stringify(val) : String(val);
            return `
              <tr>
                <td style="padding: 6px 12px; font-weight: 600; font-family: monospace; border: 1px solid var(--color-border-default, #d0d7de); background-color: var(--color-canvas-subtle, #f6f8fa);">${escapeHtml(key)}</td>
                <td style="padding: 6px 12px; border: 1px solid var(--color-border-default, #d0d7de);">${escapeHtml(displayVal)}</td>
              </tr>
            `;
          })
          .join('');

        frontMatterHtml = `
          <div class="front-matter" style="margin-bottom: 24px;">
            <table style="width: 100%; border-collapse: collapse; border: 1px solid var(--color-border-default, #d0d7de);">
              <thead>
                <tr style="background-color: var(--color-canvas-subtle, #f6f8fa);">
                  <th colspan="2" style="padding: 8px 12px; border: 1px solid var(--color-border-default, #d0d7de); text-align: left; font-size: 14px; font-weight: 600; color: var(--color-fg-muted, #57606a);">Front Matter Metadata</th>
                </tr>
              </thead>
              <tbody>
                ${rows}
              </tbody>
            </table>
          </div>
        `;
      }
    } catch (e) {
      console.error('Failed to parse front matter:', e);
      frontMatterHtml = `
        <div class="front-matter-error" style="margin-bottom: 24px; padding: 12px; border: 1px solid var(--color-danger-border, #f85149); border-radius: 6px; background-color: var(--color-danger-subtle, #ffebe9); color: var(--color-danger-fg, #cf222e);">
          <strong style="display: block; margin-bottom: 4px;">Failed to parse Front Matter YAML:</strong>
          <pre style="margin: 0; font-family: monospace; font-size: 12px; overflow-x: auto;">${md.utils.escapeHtml(yamlText)}</pre>
        </div>
      `;
    }
  }

  const tokens = md.parse(markdownContent, {});

  tokens.forEach((token) => {
    if (token.map && token.level === 0) {
      token.attrSet('data-line-begin', String(token.map[0] + 1));
    }
  });

  const renderedHtml = md.renderer.render(tokens, md.options, { genId: uniqueIdGen() });
  return frontMatterHtml + renderedHtml;
}
