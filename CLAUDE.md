# Meerkat

macOS menu bar app that shows Claude Code sessions and lets the user Allow or Deny permission requests. Design: `docs/superpowers/specs/`.

## Commands

- Use the Node version in `.nvmrc`: `source ~/.nvm/nvm.sh && nvm use`
- `npm test` compiles, then runs every test. `npm run lint` (`lint:fix` repairs spacing; run it after editing code), `npm run typecheck`, `npm run build`, `npm run dev`.

## Code style

- Comments say why, never what. Write one only for a hidden constraint, a surprising behaviour, or a workaround. If the name already says it, no comment.
- Do not narrate steps, restate a function's name, or describe an obvious type.
- Blank lines separate blocks. Put one before and after every `if`, `for`, `try`/`catch`, `switch`, and a `return` that follows other statements. Also put one between a group of variable declarations and the code that follows. Consecutive `if` blocks are each separated by one blank line. Never put two blank lines in a row, or one at the start or end of a block.
- Indent with tabs, shown 4 wide (`.editorconfig`). JSON and Markdown keep 2 spaces.
- Match the density of the existing code in the same folder.
- Tests: one behaviour per test, named for it, using real code over mocks.

## Safety

- Nothing but a user's click may produce an `allow` decision.
- Never log or persist tool input, prompts or commands.
- Never edit `~/.claude/settings.json`. Hooks are installed through the plugin only.
