---
title: Kitchen sink
count: 42
published: 2026-11-27
author:
  name: Peek
  tags: [markdown, preview]
draft: false
---

# Kitchen sink

Every rendering feature peek.nvim supports, used to check that the Deno and Bun builds render the same.

## Text and typography

Plain paragraph with **bold**, *italic*, ~~strikethrough~~, `inline code` and "smart quotes" -- dashes... ellipsis.
Autolinked URL: https://github.com/toppair/peek.nvim

Emoji shortcodes :rocket: :tada: :+1:

## Links

- External: [GitHub](https://github.com)
- Relative file: [README](../../README.md)
- Heading: [Jump to math](#math)
- Mail: [mail me](mailto:someone@example.com)
- Raw HTML new tab: <a href="https://example.com" target="_blank">example.com</a>

## Lists

1. First
2. Second
   - Nested bullet
   - Another

- [ ] Open task
- [x] Done task

## Footnotes

A sentence with a footnote.[^1] And another.[^note]

[^1]: The first footnote.
[^note]: A named footnote.

## Math

Inline math $e^{i\pi} + 1 = 0$ and a macro $x \in \R$.

$$
\int_0^\infty e^{-x^2}\,dx = \frac{\sqrt{\pi}}{2}
$$

```math
\sum_{n=1}^{\infty} \frac{1}{n^2} = \frac{\pi^2}{6}
```

## Alerts

> [!NOTE]
> Useful information.

> [!WARNING]
> Be careful.

> Plain blockquote.

## Code

```ts
export function add(a: number, b: number): number {
  return a + b;
}
```

```lua
local function greet(name)
  return 'hello ' .. name
end
```

```
no language here
```

## Mermaid

```mermaid
graph TD
  A[Start] --> B{Choice}
  B -->|yes| C[Done]
  B -->|no| A
```

```sequenceDiagram
Alice->>Bob: Hello
Bob-->>Alice: Hi
```

```
---
title: Front-matter chart
---
flowchart LR
  X --> Y
```

## Table

| Left | Center | Right |
|:-|:-:|-:|
| a | b | c |
| 1 | 2 | 3 |

## Image

![peek screenshot](../../media/peek.jpg)

## HTML

<details>
<summary>Click to expand</summary>

Hidden content.

</details>

---

The end.
