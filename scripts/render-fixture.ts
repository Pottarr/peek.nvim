// Prints the server-side render of a markdown file, for comparing output across changes.
// Usage: bun scripts/render-fixture.ts <file.md> [--syntax]
import { render } from '../app/src/markdownit.ts';

// deno-lint-ignore no-explicit-any
const runtime = globalThis as any;
const argv: string[] = runtime.Deno ? runtime.Deno.args : runtime.process.argv.slice(2);
const file = argv.find((arg) => !arg.startsWith('--'));

if (!file) throw new Error('usage: render-fixture <file.md> [--syntax]');

const content: string = runtime.Deno
  ? await runtime.Deno.readTextFile(file)
  : await runtime.Bun.file(file).text();

console.log(render(content));
