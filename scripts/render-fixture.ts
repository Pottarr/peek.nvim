// Prints the server-side render of a markdown file, for comparing output across changes.
// Usage: bun scripts/render-fixture.ts <file.md> [--syntax]
import { render } from '../app/src/markdownit.ts';

const file = Bun.argv.slice(2).find((arg) => !arg.startsWith('--'));

if (!file) throw new Error('usage: render-fixture <file.md> [--syntax]');

console.log(render(await Bun.file(file).text()));
