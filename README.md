<p align="center">
  <img src="assets/icon.png" alt="Meerkat logo" width="200">
</p>

<h1 align="center">Meerkat</h1>

<p align="center">
  <b>Keeps watch over your Claude Code sessions, from the macOS menu bar.</b>
</p>

<p align="center">
  <a href="https://github.com/kasunr89/meerkat/releases/latest"><img src="https://img.shields.io/github/v/release/kasunr89/meerkat" alt="Latest release"></a>
  <img src="https://img.shields.io/badge/platform-macOS-lightgrey" alt="Platform: macOS">
  <img src="https://img.shields.io/badge/node-%3E%3D22.12-brightgreen" alt="Node 22.12 or later">
  <img src="https://img.shields.io/badge/Claude%20Code-plugin-orange" alt="Claude Code plugin">
</p>

Meerkat shows every running Claude Code session in one small window, tells you which ones need you, and lets you answer permission requests without switching back to the terminal or editor.

**You can:**

- **See your sessions** with their status and how long they have been in it
- **Spot what is waiting** from the "N needs you" count in the menu bar
- **Allow or Deny** a permission request after reading the tool's full input

**Privacy:** everything stays on your Mac. Meerkat listens on a local socket, not a network port, and does not log or save your prompts, commands or tool input.

## Meerkat at a glance

The screenshots use demo data.

### Session list

Every session has its own colour, and a meerkat face that changes with its status. Sessions that need you come first.

<p align="center">
  <img src="screenshots/sessions.png" alt="Four sessions: needs you, working, finished and idle" width="360">
</p>

### Permission requests

A card shows the project, the tool and its full input. Click **Allow** or **Deny**, or answer in Claude as usual. Whichever comes first wins. The buttons stay off for a moment after a card appears or moves, so a stray click does nothing.

<p align="center">
  <img src="screenshots/approval.png" alt="A request from web-shop to run a Bash command, with Deny and Allow buttons" width="360">
</p>

### Connect to Claude Code

The first time, click **Connect**, then **Install**. This adds a small Meerkat plugin to Claude Code.

| 1. Connect | 2. Install |
| :---: | :---: |
| <img src="screenshots/connect.png" alt="The Connect to Claude Code panel" width="300"> | <img src="screenshots/install.png" alt="Confirming the plugin install" width="300"> |

## Finding your way around

```mermaid
flowchart LR
    icon([Menu bar icon]) -->|click| window[Meerkat window]
    icon -->|right-click| quit([Quit Meerkat])
    window -->|not connected| connect[Connect] --> install[Install] --> list[Session list]
    window -->|connected| list
    list -->|a session asks| card[Permission card] -->|Allow or Deny| list
    list -->|Disconnect| connect
```

| To | Do this |
| --- | --- |
| Open or close the window | Click the menu bar icon. It also closes when you click elsewhere. |
| See a session's full folder path | Hover over its project name. |
| Answer a request | Click **Allow** or **Deny** on its card. |
| Remove the plugin | Click **Disconnect** at the bottom of the window. |
| Quit | Right-click the menu bar icon, then **Quit Meerkat**. |

### Statuses

| Status | Meaning |
| --- | --- |
| needs you | Waiting for a permission, an answer or a plan approval |
| finished | Claude has finished its turn |
| working | Claude is busy |
| idle | Open, with nothing going on |
| running | The process was found, but its state is unknown |

## Quick start

You need macOS and [Claude Code](https://code.claude.com), so that the `claude` command exists.

### Download

The latest release is **[v0.1.0](https://github.com/kasunr89/meerkat/releases/latest)**. Pick the installer for your Mac:

| Your Mac | Download |
| --- | --- |
| Apple Silicon (M1 or later) | `Meerkat-0.1.0-arm64.dmg` |
| Intel | `Meerkat-0.1.0.dmg` |

### Build it yourself

```sh
git clone https://github.com/kasunr89/meerkat.git
cd meerkat
source ~/.nvm/nvm.sh && nvm use   # Node version from .nvmrc
npm install
npm run dist                      # installers appear in release/
```

Open the `.dmg` and drag Meerkat into Applications. The builds are not signed yet, so macOS will warn about an unidentified developer the first time. Right-click the app and choose **Open**.

To run it without packaging, use `npm start`.

Then:

1. Open Meerkat. It lives in the menu bar and has no Dock icon.
2. Click the menu bar icon, then **Connect** and **Install**. Sessions stay hidden until you connect.
3. Start a new Claude Code session. Sessions that were already open need a restart to load the plugin.

## Architecture

```mermaid
flowchart TB
    subgraph claude [Claude Code]
        session[Session]
        files[("~/.claude/sessions/&lt;pid&gt;.json")]
        hook["hook.sh (Meerkat plugin)"]
    end

    subgraph app [Meerkat, an Electron app]
        server["Socket server (Fastify)"]
        tracker[Tracker and approvals]
        watcher[Session watcher]
        ui["Window (React) and menu bar title"]
    end

    session -->|writes| files
    session -->|hook events| hook
    hook <-->|"~/.meerkat/meerkat.sock"| server
    server <--> tracker
    files -->|read every 2 s| watcher
    tracker --> watcher
    watcher --> ui
    ui -->|Allow or Deny| tracker
```

| Part | What it does |
| --- | --- |
| Session files | Claude Code writes one small file per session. Meerkat reads it for basic status. |
| Plugin | Sends hook events such as `UserPromptSubmit`, `Stop` and `PermissionRequest` to Meerkat. |
| Socket server | Receives those events on a private Unix socket. |
| Tracker and approvals | Holds pending requests in memory and works out each session's status. |
| Session watcher | Merges files, running processes and hook events into one list. |
| Window | Shows the list and the cards. It can only make the few calls in `src/preload/`. |

## How it works

What happens when Claude asks for permission:

```mermaid
sequenceDiagram
    participant C as Claude Code
    participant H as hook.sh
    participant M as Meerkat
    participant U as You

    C->>H: PermissionRequest
    H->>M: POST /permission
    M->>U: Card and "1 needs you"

    alt You click in Meerkat
        U->>M: Allow or Deny
        M-->>H: Your decision
        H-->>C: Your decision
    else You answer in Claude
        U->>C: Answer the prompt
        Note over M: Card is withdrawn
    else No answer in 5 minutes, or Meerkat is closed
        H-->>C: No output
        Note over C: Claude's own prompt applies
    end
```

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
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite with live reload, and Electron |
| `npm test` | Compile, then run every test |
| `npm run lint` | Check the code style (`lint:fix` repairs spacing) |
| `npm run typecheck` | Type check without building |
| `npm run build` | Build the app |
| `npm run pack` | Unpacked app in `release/`, for a quick check |
| `npm run dist` | Installers in `release/` |

The code is TypeScript. The window is React, built with Vite. The code style is in [`CLAUDE.md`](CLAUDE.md).

```
src/main/       Electron main process: sessions, socket server, approvals, connect
src/preload/    the few calls the window may use
src/shared/     types shared by all parts
src/ui/         the React window
plugin/         the Claude Code plugin that ships inside the app
screenshots/    images used in this README
```

## Status

Early. The session list, live status and approvals work, and packaging builds. Signing, notarization and updates are still to do.

## Support

Found a bug or want a feature? [Open an issue](https://github.com/kasunr89/meerkat/issues). For security problems, follow [`SECURITY.md`](SECURITY.md) instead.

## License

[MIT](LICENSE)

---

<p align="center"><b>Stop checking terminals. Let the meerkat keep watch.</b></p>
