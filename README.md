# Meerkat

Keeps watch over your Claude Code sessions.

Meerkat is a macOS menu bar app. It shows every running Claude Code session in one small window, tells you which ones need you, and lets you Allow or Deny permission requests without switching back to the terminal or editor.

## What it does

- **Lists your sessions.** Each one has its own colour and a meerkat face that changes with its status: working, idle, needs you, or finished. Sessions started before the app opened are included.
- **Shows what needs you.** The menu bar shows "N needs you" when sessions are waiting for permission.
- **Answers permission requests.** A card shows the project, the tool and its full input. Click Allow or Deny, or answer in Claude as usual. Whichever comes first wins.

## Requirements

- macOS
- [Claude Code](https://code.claude.com) installed, so that the `claude` command exists

## Install

Build it from source:

```sh
source ~/.nvm/nvm.sh && nvm use   # Node version from .nvmrc
npm install
npm run dist                      # installers appear in release/
```

Open the `.dmg` and drag Meerkat into Applications. The builds are not signed yet, so macOS will warn about an unidentified developer the first time. Right-click the app and choose **Open**.

To run it without packaging, use `npm start`.

## Use

1. Open Meerkat. It lives in the menu bar and has no Dock icon.
2. Click the menu bar icon, then **Connect** and **Install**. This installs a small Meerkat plugin into Claude Code. Sessions stay hidden until you connect.
3. Start a new Claude Code session. Sessions that were already open need a restart to load the plugin.

**Disconnect** in the window removes the plugin again.

## How it works

```
Claude Code session ──writes──▶ ~/.claude/sessions/<pid>.json
        │  ▲
  event │  │ allow / deny
        ▼  │
  hook.sh (the Meerkat plugin)
        │  ▲
        ▼  │
  ~/.meerkat/meerkat.sock ◀──▶ Meerkat (Electron)
```

- Claude Code writes one small file per session. Meerkat reads it for basic status, including `waiting` while a permission prompt is open.
- The plugin sends hook events (`UserPromptSubmit`, `Stop`, `PermissionRequest` and others) to Meerkat over a private socket. The socket is not a network port.
- For a permission request, the hook waits until you click. If Meerkat is closed, quits, or you don't answer within 5 minutes, the hook prints nothing and Claude's own prompt applies.
- Meerkat keeps only the fields it needs from each event. It does not keep your prompts, and it holds commands in memory only.

## Safety

- Only your click can produce an `allow`. No click, an error or a timeout leaves the decision to Claude.
- Claude Code's own deny rules still apply, even if you click Allow.
- Meerkat never edits `~/.claude/settings.json`. Hooks are installed through the plugin only.
- The socket folder is `0700` and the socket `0600`, so only your user can reach it.

## Limitations

- macOS only, Claude Code only.
- Tested with Claude Code 2.1.353 in the terminal. The VS Code chat view has not been checked, and the session file format is undocumented, so a Claude Code update could change it.
- Claude Code on the web (claude.ai/code) is not covered. Those sessions run in the cloud and there is no documented way to list them.
- Multiple-choice questions and plan approvals are left to Claude. Allow and Deny cannot answer them.
- No updates or start at login yet.

## Development

```sh
source ~/.nvm/nvm.sh && nvm use
npm install
npm run dev        # Vite with live reload, and Electron
npm test           # compile, then run every test
npm run lint       # lint:fix repairs spacing
npm run typecheck
npm run build
npm run pack       # unpacked app in release/, for a quick check
```

The code is TypeScript. The window is React, built with Vite. The code style is in `CLAUDE.md`: tab indentation, blank lines between blocks, and comments only for the why.

```
src/main/       Electron main process: sessions, socket server, approvals, connect
src/preload/    the few calls the window may use
src/shared/     types shared by all parts
src/ui/         the React window
plugin/         the Claude Code plugin that ships inside the app
docs/           design spec
```

The design and the reasoning behind it are in `docs/superpowers/specs/2026-12-17-meerkat-design.md`.

## Status

Early. The session list, live status and approvals work, and packaging builds. Signing, notarization and updates are still to do.
