# pi-learning-extensions

A collection of [pi](https://github.com/badlogic/pi-mono) extensions built while learning the pi extension API.

## Installation

Clone into pi's extensions directory so all extensions are auto-discovered:

```bash
cd ~/.pi/agent/extensions
git clone https://github.com/matthew-oconnell/pi-learning-extensions

# Install dependencies for extensions that need them
cd pi-learning-extensions/context-viz && npm install
```

Restart or `/reload` pi. Each subdirectory is picked up automatically as a separate extension.

---

## Extensions

### [context-viz](./context-viz/)

Visualizes the LLM context window in real time — token counts and proportional breakdowns across every segment of each API call.

**Footer (always visible):** Color-coded bar showing how tokens are distributed across system prompt, skills, context files, history, tool results, and free space.

**Overlay (`/context`):** Full-screen panel with proportional segment boxes and epoch snapshots for comparing context state across time.

| Command | Description |
|---|---|
| `/context` | Open the context overlay |
| `/context-snapshot [label]` | Save the current context state as a named epoch |

Requires `npm install` (uses `tiktoken` for exact token counts).

---

### [verbose-tools](./verbose-tools/)

Makes all tool calls extremely explicit in the TUI using a function-call style:

```
bash(find . -name '*.ts' | head -20)
  → 12 lines · exit 0

write(src/foo.ts, <487 lines>)
  → written

edit(src/foo.ts, <3 edits>)
  → +12 / -4
```

Designed as a teaching tool to make the LLM agent loop visible and legible. Active by default; toggle with `/verbose-tools`. No dependencies needed.

| Command | Description |
|---|---|
| `/verbose-tools` | Toggle verbose rendering on/off |

---

## Structure

```
pi-learning-extensions/
├── README.md
├── context-viz/          # Context window visualizer
│   ├── index.ts
│   ├── state.ts
│   ├── epochs.ts
│   ├── footer.ts
│   ├── overlay.ts
│   ├── tokenizer.ts
│   ├── palette.ts
│   └── package.json      # tiktoken dependency
└── verbose-tools/        # Verbose tool rendering
    └── index.ts
```

Each extension is fully self-contained. Extensions with npm dependencies have their own `package.json` and `node_modules/`.
