local config = require('peek.config')

local chansend = vim.fn.chansend
local concat = table.concat
local tbl_map = vim.tbl_map

local module = {}

local cwd = debug.getinfo(1, 'S').source:sub(2):match('(.*[/\\])')
local cmd, channel

local function lentouint32(str)
  local len = string.len(str)
  local t = {}
  for i = 4, 1, -1 do
    t[i] = math.fmod(len, 256)
    len = math.floor((len - t[i]) / 256)
  end
  return string.char(unpack(t))
end

local function message(chunks)
  return concat(tbl_map(function(chunk)
    return lentouint32(chunk) .. chunk
  end, chunks))
end

function module.setup()
  local sep = vim.loop.os_uname().sysname:match('Windows') and '\\' or '/'
  local args = {
    '--logfile=' .. string.format('%s%speek.log', vim.fn.stdpath('log'), sep),
    '--theme=' .. config.get('theme'),
    '--app=' .. vim.json.encode(config.get('app')),
  }

  if config.get('syntax') then
    table.insert(args, '--syntax')
  end

  cmd = vim.list_extend({
    'bun',
    '../../app/src/main.ts',
  }, args)
end

local function on_request(line)
  local ok, request = pcall(vim.json.decode, line)
  if not ok or type(request) ~= 'table' then
    return
  end

  if request.action == 'open-file' and type(request.path) == 'string' then
    -- Jumps to the window if the file is already open, otherwise opens a new tab.
    local ok_cmd, err = pcall(vim.cmd, 'tab drop ' .. vim.fn.fnameescape(request.path))
    if not ok_cmd then
      vim.api.nvim_notify('Peek: ' .. err, vim.log.levels.ERROR, {})
    end
  end
end

function module.init(on_exit)
  if channel then
    return
  end

  local pending = ''

  channel = vim.fn.jobstart(cmd, {
    cwd = cwd,
    -- One JSON request per line. The last item is a partial line, or '' when complete.
    on_stdout = function(_, data)
      data[1] = pending .. data[1]
      pending = table.remove(data)
      for _, line in ipairs(data) do
        on_request(line)
      end
    end,
    stderr_buffered = true,
    on_stderr = function(_, err)
      vim.fn.jobstop(channel)
      local content = table.concat(err, '\n'):gsub('\27[[0-9;]*m', '')
      if content:len() > 0 then
        if content:match("assertion 'main_loops != NULL' failed") then
          return
        end
        vim.api.nvim_notify('Peek error: ' .. content, vim.log.levels.ERROR, {})
      end
    end,
    on_exit = function()
      vim.fn.chanclose(channel)
      channel = nil
      on_exit()
    end,
  })

  module.show = function(content)
    chansend(channel, message({ 'show', content }))
  end

  module.scroll = function(line)
    chansend(channel, message({ 'scroll', line }))
  end

  module.base = function(path)
    chansend(channel, message({ 'base', path }))
  end

  module.title = function(title)
    chansend(channel, message({ 'title', title }))
  end
end

module.stop = function()
  if channel then
    vim.fn.jobstop(channel)
  end
end

return module
