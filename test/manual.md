---
title: peek.nvim manual test
runtime: bun
date: 2026-11-28
checked_by:
  name: you
  tools: [neovim, webview]
---

# peek.nvim manual test

Open this file in Neovim and press `<leader>mp`. Work through the sections in order. Each test says what to do,
what you should see, and what it proves. Tick a box by changing `[ ]` to `[x]` in Neovim. The checkbox in the
preview should update as you type, so ticking boxes doubles as a live-update test.

If something doesn't match, note the section number and check the log (section 12).

**Contents.** Click these: each one should scroll the preview to that section and nothing else (section 6 explains
why).

- [1. Open the preview](#1-open-the-preview)
- [2. Live update](#2-live-update)
- [3. Scroll sync](#3-scroll-sync)
- [4. Rendering](#4-rendering)
- [5. Preview keys](#5-preview-keys)
- [6. Links in the preview](#6-links-in-the-preview)
- [7. Navigating away and back](#7-navigating-away-and-back)
- [8. Link windows](#8-link-windows)
- [9. Big files](#9-big-files)
- [10. Closing](#10-closing)
- [11. Optional: other app modes](#11-optional-other-app-modes)
- [12. Optional: logs and security](#12-optional-logs-and-security)

## 1. Open the preview

- [ ] **Do:** press `<leader>mp`.
  **Expect:** a window titled `Peek preview` opens, and i3 places it the way it did before. No "Peek error" popup
  appears in Neovim.
  **Tests:** the Lua launcher starts `bun`, the server, and the webview (GTK 4 / WebKitGTK 6).
- [ ] **Expect:** the table at the very top lists `title`, `runtime`, `date`, `checked_by`.
  `date` shows as `"2026-11-28T00:00:00.000Z"`, and `checked_by` as JSON.
  **Tests:** YAML front matter through `js-yaml`.

## 2. Live update

- [ ] **Do:** without saving, type anything at the end of this line →
  **Expect:** the preview shows your text almost instantly.
  **Tests:** framed stdin from Neovim to the server to the WebSocket.
- [ ] **Do:** `:w`.
  **Expect:** nothing visibly changes, and there's no error.
  **Tests:** the save path (`BufWritePost`).

## 3. Scroll sync

- [ ] **Do:** move the cursor with `}` / `{`, then jump with `G` and `gg`.
  **Expect:** the preview follows, keeping the cursor's section roughly in the middle.
  **Tests:** the `scroll` messages and the client's line mapping (the `pairs()` helper replaced Deno's
  `slidingWindows`).

## 4. Rendering

Check each item against what's described.

- [ ] Text: **bold**, *italic*, ~~struck~~, `code`, "smart quotes" -- en dash... ellipsis.
- [ ] Emoji: :rocket: :tada: :+1: (should show 🚀 🎉 👍).
- [ ] Task list: these checkboxes render as boxes, not `[ ]` text.
- [ ] Footnote: this sentence has one.[^check] A superscript link appears, and the note is at the bottom.
- [ ] Inline math: $e^{i\pi} + 1 = 0$ and $x \in \R$ (the `\R` macro becomes a blackboard-bold R).
- [ ] Block math, typeset and centred:

$$
\int_0^\infty e^{-x^2}\,dx = \frac{\sqrt{\pi}}{2}
$$

- [ ] Alerts: a blue "Note" box and an orange "Warning" box:

> [!NOTE]
> This is a note.

> [!WARNING]
> This is a warning.

- [ ] Code: coloured keywords and strings (syntax highlighting is on by default):

```ts
export function add(a: number, b: number): number {
  return a + b; // comment
}
```

- [ ] Mermaid: a flowchart drawn as a diagram, not as text. It shows a spinner for a moment first.

```mermaid
graph LR
  A[Neovim] -->|stdin| B(Bun server)
  B -->|WebSocket| C{Webview}
  C -->|links| D[Peek link windows]
```

- [ ] Table with left, centre and right aligned columns:

| Left | Centre | Right |
|:-|:-:|-:|
| a | b | c |

- [ ] Image: the peek screenshot appears below.
  **Tests:** local files are served through the server's filesystem fallback.

![peek screenshot](../media/peek.jpg)

- [ ] Collapsible block: clicking "Click to expand" opens it. Type in section 2 afterwards: it should stay open.

<details>
<summary>Click to expand</summary>

Hidden content.

</details>

## 5. Preview keys

Click into the preview window first, so it has focus.

- [ ] **Do:** `j` / `k`, `d` / `u`, `g` / `G`.
  **Expect:** scroll down/up, half a page down/up, top/bottom.
- [ ] **Do:** `Ctrl+=`, `Ctrl+-`, `Ctrl+0`.
  **Expect:** text zooms in and out and then resets, with a percentage label flashing in the corner.

## 6. Links in the preview

Before this change, every link here opened a blank browser window.

- [ ] **Do:** click [jump to Big files](#9-big-files), and the footnote marker in section 4.
  **Expect:** the preview scrolls, and nothing opens.
  **Tests:** heading links scroll without loading a new page.
- [ ] **Do:** click [README.md](../README.md), then switch to Neovim (focus stays on the preview).
  **Expect:** README.md is open in a new tab, and the preview now shows README.md. Go back to this tab with
  `gT`: the preview switches back to this file.
  **Tests:** local links reach Neovim through the server's stdout, and `auto_load` follows the tab.
- [ ] **Do:** click the README.md link again.
  **Expect:** Neovim jumps to the README.md tab instead of opening a second one.
- [ ] **Do:** click [the fixtures folder](fixtures/).
  **Expect:** a new tab shows `test/fixtures` in your Neovim file explorer (oil).
- [ ] **Do:** click [the screenshot](../media/peek.jpg).
  **Expect:** your image viewer opens it, and Neovim doesn't open a tab.
  **Tests:** binary files go to the system's default app.
- [ ] *(Optional)* **Do:** click [send mail](mailto:someone@example.com).
  **Expect:** your mail client opens, or nothing happens if you don't have one.
  **Tests:** other link types go to the system handler.

## 7. Navigating away and back

- [ ] **Do:** click [Neovim on Wikipedia](https://en.wikipedia.org/wiki/Neovim) (a normal click).
  **Expect:** the *preview window itself* shows the Wikipedia article.
  **Tests:** in-place navigation.
- [ ] **Do:** while the article is showing, change the word ORIGINAL on this line in Neovim: `ORIGINAL`.
  Then focus the preview window and press `Alt+←`.
  **Expect:** the preview comes back, already showing your edit, near where your cursor is.
  **Tests:** WebKit restores the page from its cache, the client reloads, and the server replays the latest
  content.
- [ ] **Do:** `Alt+→`, then click any link in the article to go one page deeper, then press `Alt+Home`.
  **Expect:** `Alt+→` shows the article again, and `Alt+Home` jumps straight back to the preview.
- [ ] **Do:** repeat with your **mouse back/forward side buttons**.
  **Expect:** the same as `Alt+←` / `Alt+→`, moving exactly one page per press. Two pages per press would mean
  WebKit also handles these buttons itself. Tell me if that happens.

## 8. Link windows

- [ ] **Do:** `Ctrl`+click [Wikipedia: Markdown](https://en.wikipedia.org/wiki/Markdown).
  **Expect:** a *new* window titled `Peek link` shows the Wikipedia page. The preview doesn't move, and your
  `Peek preview` i3 rules don't apply to the new window.
  **Tests:** the server spawning and tracking a link window.
- [ ] **Do:** middle-click [Bun on Wikipedia](https://en.wikipedia.org/wiki/Bun_(software)).
  **Expect:** another `Peek link` window.
- [ ] **Do:** click <a href="https://en.wikipedia.org/wiki/WebKit" target="_blank">this target=_blank link</a> normally.
  **Expect:** another `Peek link` window, because the link asks for a new tab.
- [ ] **Do:** in the Wikipedia link window, `Ctrl`+click any link on the page.
  **Expect:** yet another `Peek link` window.
  **Tests:** the injected script on external sites.
- [ ] **Do:** in a link window, follow a normal link, then press `Alt+←`.
  **Expect:** it goes back. `Alt+Home` does nothing in link windows, only in the preview.
- [ ] **Do:** close one link window with your window manager.
  **Expect:** only that window closes. The preview keeps working.

## 9. Big files

The `throttle_at` setting is 200 KB. This test pushes the file past it.

- [ ] **Do:** put your cursor on the empty line below this list, and run:
  `:put =repeat(['Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor.'], 3000)`
  **Expect:** about 240 KB of text appears in the preview within a second or two, and Neovim stays responsive.
- [ ] **Do:** type a few characters inside the new text, then press `u` until it's gone.
  **Expect:** the preview keeps up with a small delay and never freezes or shows garbled text.
  **Tests:** large stdin frames split across many reads (the rewritten `readChunks`), and throttling.

<!-- the :put text lands below this comment -->

## 10. Closing

- [ ] **Do:** with some link windows still open, press `<leader>mp`.
  **Expect:** the preview **and every `Peek link` window** close.
- [ ] **Do:** in a terminal, run `pgrep -af '[p]eek.nvim/app/src'`.
  **Expect:** no output, so no leftover processes. The `[p]` stops `pgrep` matching its own command line.
- [ ] **Do:** open the preview again, then close its window with your window manager (not `<leader>mp`).
  Then run `:lua print(require('peek').is_open())`.
  **Expect:** `false`. Pressing `<leader>mp` opens it again.
- [ ] **Do:** open the preview, then quit Neovim with `:qa`. Run the `pgrep` command again.
  **Expect:** no output.
  **Tests:** every exit path (window closed, `jobstop`, stdin EOF) kills all windows.

## 11. Optional: other app modes

Change `app` in your `peek.setup({ ... })`, restart Neovim, and reopen this file.

- [ ] `theme = 'light'`: the preview and the mermaid diagram are light.
- [ ] `app = 'browser'`: the preview opens in your default browser. Clicking a web link opens a **new tab** and the
  preview tab stays connected. Closing the preview tab makes `require('peek').is_open()` return `false` about
  2 s later.
- [ ] `app = { 'google-chrome-stable', '--app=' }` (your old setting): clicking a web link opens the **real page**
  in a Chrome tab, not a blank one.

## 12. Optional: logs and security

- [ ] **Do:** `:e ~/.local/state/nvim/peek.log`.
  **Expect:** lines like `INFO      12345    28/11/2026, 10:00:00.000  listening on 127.0.0.1:PORT`, plus
  `Opening link window: …` for section 8. `webview stderr: libva info …` lines are normal WebKit chatter. They're
  kept out of Neovim on purpose.
- [ ] **Do:** with the preview open, take `PORT` from the newest `listening on` line and run:
  `curl -s -o /dev/null -w '%{http_code}\n' -H 'Host: evil.test' http://127.0.0.1:PORT/`
  **Expect:** `403`. The same command without `-H …` returns `200`.
  **Tests:** protection against other websites reaching the preview server.
- [ ] **Do:** `ss -ltnp | grep bun`.
  **Expect:** the server listens on `127.0.0.1:PORT` only, not `0.0.0.0`.

---

All done. Anything that didn't match is worth a note: the section number, what you saw, and the matching lines from
`peek.log`.

[^check]: Footnote text. Its back-link (↩) should scroll back up, and not open anything.
