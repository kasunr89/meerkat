# Meerkat: design

Keeps watch over your Claude Code sessions.

Status: draft, waiting for approval
Date: 2026-12-17

Items marked **(proposed)** are the author's calls, not yet agreed. Everything else was decided in conversation.

## Intent

Show the status of every running Claude Code session in one macOS menu bar app. When a session needs permission or input, let the user respond from the app without opening that session in VS Code or a terminal.

This replaces the existing app in this folder. The user also wants to understand what is being built, so it is built in small steps, each explained and run before the next.

## Goals

1. See all running sessions, including ones started before the app.
2. See what each one is doing: working, idle, needs you, finished.
3. Allow or deny permission requests from the app.
4. Be shippable to other macOS users as one download.

## Non-goals for now

- Windows and Linux
- Starting sessions, or sending them prompts
- "Always allow" rules
- Mac App Store (its sandbox would block reading Claude's files and running `claude`)
- Notifications, pinning, open in VS Code, auto-update

## What would make it a failure

- It approves something the user did not click Allow on.
- It slows down or breaks Claude Code, including when the app is closed.
- It damages the user's Claude settings.

## Architecture

```
Claude Code session ── writes ──▶ ~/.claude/sessions/<pid>.json
      │  ▲                                   │ read (step 1)
event │  │ allow / deny                      │
      ▼  │                                   │
  hook.sh  (from the plugin, step 2)         │
      │  ▲                                   │
      ▼  │                                   │
~/.meerkat/meerkat.sock                      │
      │  ▲                                   │
┌─────▼──┴───────── Electron app ────────────▼───┐
│ Main process: session list, socket, menu bar   │
│ Preload:      the few calls the window may use │
│ Window:       session list, Allow / Deny       │
└────────────────────────────────────────────────┘
```

## Finding sessions (proposed change)

The conversation settled on scanning for `claude` processes. While checking that, we found that Claude Code (2.1.351) writes one file per running session at `~/.claude/sessions/<pid>.json`. Fields seen:

| Field | Use |
|---|---|
| `pid` | Check the session is still alive |
| `sessionId` | Matches `session_id` in hook events |
| `cwd` | Project folder |
| `name` | Readable title, such as "Uninstalling kimchi" |
| `status`, `statusUpdatedAt` | `idle` and `busy` seen so far |

This is better than a process scan alone: it gives basic status without hooks, tells apart two sessions in the same folder, and links process IDs to session IDs.

**Risk:** we found no documentation for this file, so a Claude Code update could change it. Therefore:

- Only `sessions/files.ts` knows the format.
- Missing fields and unknown `status` values show as "Running", never as an error.
- If the folder is missing or has no usable files, fall back to a process scan (`ps` for `claude`, `lsof` for its folder), which can only show "Running".
- The extension's process is named by its full path (`.../native-binary/claude`) and has no terminal. We also saw a second such process with no session file, so the fallback scan could list a session that doesn't exist.
- A file whose process is gone is ignored. Process IDs get reused, so also check that the process is `claude`.
- The app only reads `*.json` here. It never writes to this folder and never opens the `.key` files beside them.

Refresh every 2 seconds. Polling is simpler to understand than file watching and also catches crashed sessions.

## Status rules

| Signal | Status shown |
|---|---|
| File says `busy` | Working |
| File says `idle` | Idle |
| Anything else | Running |
| Hook `UserPromptSubmit`, `PostToolUse`, `PostToolUseFailure` | Working |
| Hook `PermissionRequest`, `Elicitation` | Needs you |
| Hook `PreToolUse` for `AskUserQuestion` or `ExitPlanMode` | Needs you |
| Hook `Notification` of type permission prompt, question dialog or agent needs input | Needs you |
| Hook `Stop`, `StopFailure` | Finished |
| Hook `SessionStart` | Idle |
| Hook `SessionEnd`, or the process is gone | Removed |

From step 2, whichever signal is newer wins, with two exceptions: `idle` does not replace "Finished", and "Needs you" stays until a later hook event, or the request is answered or dropped.

One-shot `claude -p` runs (session file `entrypoint` is `sdk-cli`, checked 2026-12-20) are not listed.

Sort order: needs you, finished, working, idle, running.

```
 menu bar:  ◉ 1 needs you
 ┌────────────────────────────────────┐
 │ 🟠 my-app           needs you   2m │
 │    Fix login redirect              │
 │ 🔵 word-smith       working    40s │
 │    Add spell checker               │
 └────────────────────────────────────┘
```

## The plugin (step 2)

```
plugin/
├── .claude-plugin/plugin.json
├── .claude-plugin/marketplace.json
└── hooks/
    ├── hooks.json
    └── hook.sh
```

- `hooks.json` runs `hook.sh` for the events in the status table above, using `${CLAUDE_PLUGIN_ROOT}` for the path.
- `hook.sh` sends the event JSON through the socket with the `curl` that ships with macOS. It always exits 0.
- Status events have a 2 second limit (1 second for `SessionEnd`) and print nothing.
- In step 2, `PermissionRequest` is also status only. It starts waiting for an answer in step 3.

## The socket (step 2)

- Path: `~/.meerkat/meerkat.sock`. Folder mode `0700`, socket mode `0600`.
- The main process runs a Fastify server on it, with `listen({ path })`. The app opens no network port.
- Two routes: `POST /event` replies at once, and `POST /permission` replies when the user clicks.
- `hook.sh` must send `Content-Type: application/json`, or Fastify rejects the request.
- Only one copy of the app may run. At startup, if a socket file exists and nothing answers, delete it and continue.
- Fastify schemas and its body size limit reject malformed or oversized requests. The app keeps only the fields it needs, and does not keep prompts.

## Approvals (step 3)

1. `PermissionRequest` runs `hook.sh permission`, which waits for the app's reply.
2. The app gives the request its own ID and shows the project, tool and **full** input.
3. The user clicks Allow or Deny. The answer applies to that request ID only, once.
4. The app replies and the script prints the decision:

```json
{"hookSpecificOutput":{"hookEventName":"PermissionRequest","decision":{"behavior":"allow"}}}
```

Rules:

- No click means no decision. If the app is closed, quits, errors or times out, the script prints nothing and Claude's normal prompt applies.
- The wait limit is 5 minutes **(proposed)**.
- If the connection drops, the request disappears from the app and can no longer be answered.
- Input is displayed as plain text, never as HTML.
- Commands are held in memory only, and never logged.
- Claude Code's own deny rules still apply, even if the app says allow.

This does not protect against malware already running as the same user, which could edit Claude's settings directly.

## Window security

`contextIsolation` and `sandbox` on, `nodeIntegration` off, local content only (in development, also the Vite address). The preload exposes only: get sessions, receive updates, answer a request, connect, disconnect. The main process validates every argument.

## Connecting to Claude Code and shipping

The plugin ships inside the app, so users download one thing.

- **Connect:** after the user confirms, copy the plugin to `~/Library/Application Support/Meerkat/plugin`, then run `claude plugin marketplace add` and `claude plugin install`.
- **Disconnect:** uninstall the plugin and remove that marketplace.
- Apps opened from Finder may not find `claude`, so look in common install locations as well. If that fails, show the commands for the user to run.
- The app never edits `~/.claude/settings.json` itself.

Public release needs `electron-builder`, an Apple Developer ID, notarization, and builds for Apple Silicon and Intel. This can wait until the app is worth sharing.

## Repo layout

```
src/
├── main/              runs in Node
│   ├── main.ts        startup
│   ├── window.ts      the window
│   ├── tray.ts        menu bar icon
│   ├── ipc.ts         messages to and from the window
│   ├── server.ts      socket server (step 2)
│   ├── connect.ts     installs and removes the plugin (step 2)
│   └── sessions/      finds sessions, holds the list
├── preload/           preload.ts
├── shared/            types used by all parts
└── ui/                React window, built with Vite
scripts/               development launcher
assets/                icons kept from the old app
plugin/                (step 2)
docs/
```

Tests sit beside the file they test.

Everything is TypeScript. The window uses React, built with Vite. The rest is compiled with `tsc` before Electron runs it. Compiled output goes to `dist/`. `if` statements always use braces.

- Development: Vite serves the window with live reload, and Electron loads it from that local address.
- Release: Vite builds static files, and Electron loads those from disk. No Vite server ships with the app.

## Build steps

1. **All running sessions.** Menu bar app, window, and session list with working or idle. No plugin, no changes to Claude.
2. **Live status.** Socket, plugin, and Connect button. Adds "needs you" and "finished".
3. **Approvals.** Allow and Deny.
4. **Answering Claude's questions.** Only if research shows it is possible.
5. **Shipping.** Signing, notarization, release.

Each step is usable before the next starts.

## Approaches considered

**Connection:** private socket (chosen); localhost port (other programs could impersonate the app, and `SessionStart` does not support HTTP hooks); status files (awkward for two-way approvals).

**Hook setup:** plugin (chosen); editing `settings.json` from the app (one less piece, but a bug could break the user's setup).

**App:** Electron (chosen, one language throughout: TypeScript); Tauri (smaller, needs Rust); Swift (most native, new language).

**Server:** Fastify (chosen, built-in validation, size limits and easy testing); Node's `http` module (no dependency, but more hand-written checks).

**Window:** React with Vite (chosen, suits a window that will gain approval cards and a connect screen); plain DOM code (no framework, but more hand-written screen updates).

## To test along the way

| Question | Step |
|---|---|
| Chat view sessions (VS Code extension) are registered, with `entrypoint` `claude-vscode` (checked 2026-12-17). Does their `status` change to `busy`? Only `idle` seen. | 1 |
| Does `status` have values besides `idle` and `busy`, such as one for waiting on permission? | 1 |
| Does Claude's own prompt stay usable while the hook waits? | 3 |
| Does the script stop if the user answers in Claude instead? | 3 |
| Can a hook answer `AskUserQuestion`? | 4 |

If Claude's own prompt is blocked during the wait, revisit the 5 minute limit before building step 3.

## Testing

- Automated tests for `sessions/` (missing fields, dead process, unknown status, fallback) and, later, for the request and reply logic, especially that nothing but an Allow click can produce "allow".
- `hook.sh` tested with the app running, closed, and not responding.
- Each step checked by hand with real sessions.

## The old app

The old code in this folder is to be deleted, except `assets/`. The folder is not a Git repo, so this cannot be undone. It needs a fresh confirmation right before it happens.
