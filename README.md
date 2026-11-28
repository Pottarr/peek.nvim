# peek.nvim

> [!NOTE]
> This is a custom fork of `toppair/peek.nvim` optimized specifically for my own workflow.

### 🔄 Fork Enhancements
- **Runs on [Bun](https://bun.sh)** instead of Deno, whose runtime development ends in 2027. All dependencies are pinned npm packages.
- **Links open inside the preview**:
  - **Web links**: a click opens the page in the preview window. Use `Alt+←` to come back. `Ctrl`+click or middle-click opens the page in a separate `Peek link` window.
  - **Heading links** (`#section`): scroll the preview.
  - **Local files**: open in a new Neovim tab, or jump to the file if it's already open, making it extremely easy to navigate local workspace notes. Directories open in Neovim's file explorer (netrw, oil, …). Binary files such as images open in their default app.
  - **Other links** (e.g. `mailto:`): open with your system's default handler.
  - With a browser `app`, web links open in a new browser tab.
- **YAML Front-Matter Support**: Parses and renders YAML front-matter syntax metadata inside a neat, Github-styled table at the top of the markdown preview.

*Markdown preview plugin for [Neovim](https://github.com/neovim/neovim)*

![preview](media/peek.jpg)

### :sparkles: Features

- live update
- synchronized scrolling
- github-style look
- [TeX](https://github.com/KaTeX/KaTeX) math
- [Mermaid](https://github.com/mermaid-js/mermaid) diagrams

### :battery: Requirements

- [Bun](https://bun.sh) 1.4 or newer
- Linux, for the default webview window: GTK 4 and WebKitGTK 6.0
  - Fedora: `sudo dnf install gtk4 webkitgtk6.0`
  - Debian/Ubuntu: `sudo apt install libgtk-4-1 libwebkitgtk-6.0-4`
  - Arch: `sudo pacman -S gtk4 webkitgtk-6.0`

### :electric_plug: Installation

##### lazy.nvim

```lua
{
    "Pottarr/peek.nvim",
    event = { "VeryLazy" },
    build = "bun run build",
    config = function()
        require("peek").setup()
        vim.api.nvim_create_user_command("PeekOpen", require("peek").open, {})
        vim.api.nvim_create_user_command("PeekClose", require("peek").close, {})
    end,
},
```

### :wrench: Configuration

```lua
-- default config:
require('peek').setup({
  auto_load = true,         -- whether to automatically load preview when
                            -- entering another markdown buffer
  close_on_bdelete = true,  -- close preview window on buffer delete

  syntax = true,            -- enable syntax highlighting, affects performance

  theme = 'dark',           -- 'dark' or 'light'

  update_on_change = true,

  app = 'webview',          -- 'webview', 'browser', string or a table of strings
                            -- explained below

  filetype = { 'markdown' },-- list of filetypes to recognize as markdown

  -- relevant if update_on_change is true
  throttle_at = 200000,     -- start throttling when file exceeds this
                            -- amount of bytes in size
  throttle_time = 'auto',   -- minimum amount of time in milliseconds
                            -- that has to pass before starting new render
})
```

### :paperclip: `app` option

Preview opens in a [webview](https://github.com/tr1ckydev/webview-bun) window by default.
You can set this option to `'browser'` (will use your default browser as previewer) or
specify browser along with arguments:

`app = 'chromium'`

`app = { 'chromium', '--new-window' }`

[Chromium based browser](https://en.wikipedia.org/wiki/Chromium_(web_browser)#Browsers_based_on_Chromium) is recommended.

### :bulb: Usage

| method ||
|-|-|
| open    | Open preview window                                 |
| close   | Close preview window                                |
| is_open | Returns `true` if preview window is currently open  |

Example command setup:

```lua
vim.api.nvim_create_user_command('PeekOpen', require('peek').open, {})
vim.api.nvim_create_user_command('PeekClose', require('peek').close, {})
```

The following keybinds are active when preview window is focused:

| key ||
|-|-|
| k | scroll up               |
| j | scroll down             |
| u | scroll up half a page   |
| d | scroll down half a page |
| g | scroll to top           |
| G | scroll to bottom        |

In the webview, these also work on any page you've navigated to from a link:

| key ||
|-|-|
| Alt+← / mouse back    | back                                         |
| Alt+→ / mouse forward | forward                                      |
| Alt+Home              | back to the preview (main window only)       |
| Ctrl+click / middle-click | open the link in a new `Peek link` window |

### :mag: Preview window

Use your window manager to set preview window properties. Window title is `Peek preview`.
Windows opened from links are titled `Peek link`, so rules matching `^Peek preview$` don't apply to them.

**[i3wm](https://i3wm.org/) examples:**

```
# do not focus preview window on open
no_focus [title="^Peek preview$"]
```

Use `i3-msg` to manipulate current layout and open preview window at desired position:

```lua
local peek = require('peek')

vim.api.nvim_create_user_command('PeekOpen', function()
  if not peek.is_open() and vim.bo[vim.api.nvim_get_current_buf()].filetype == 'markdown' then
    vim.fn.system('i3-msg split horizontal')
    peek.open()
  end
end, {})

vim.api.nvim_create_user_command('PeekClose', function()
  if peek.is_open() then
    peek.close()
    vim.fn.system('i3-msg move left')
  end
end, {})
```

