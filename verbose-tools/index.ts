/**
 * Verbose Tools Extension
 *
 * Makes all tool calls extremely explicit in the TUI using a function-call style:
 *
 *   bash(find . -name '*.ts' | head -20)
 *     → 12 lines · exit 0
 *
 *   write(src/foo.ts, <487 lines>)
 *     → written
 *
 * Designed as a teaching tool to make the LLM agent loop visible and legible.
 *
 * Usage:
 *   - Active by default when extension is loaded
 *   - Toggle with: /verbose-tools
 *   - Footer badge shows "● verbose" when active
 */

import type {
	BashToolDetails,
	EditToolDetails,
	ExtensionAPI,
	FindToolDetails,
	GrepToolDetails,
	LsToolDetails,
	ReadToolDetails,
} from "@mariozechner/pi-coding-agent";
import {
	createBashTool,
	createEditTool,
	createFindTool,
	createGrepTool,
	createLsTool,
	createReadTool,
	createWriteTool,
} from "@mariozechner/pi-coding-agent";
import { Text } from "@mariozechner/pi-tui";

// ─── helpers ──────────────────────────────────────────────────────────────────

/**
 * Format a generic string argument.
 * Multi-line or long strings become "<N lines>" / "<N chars>"
 * so the call signature stays scannable.
 */
function fmtStr(s: string, maxLen = 60): string {
	const lines = s.split("\n");
	if (lines.length > 1) return `<${lines.length} lines>`;
	if (s.length > maxLen) return `<${s.length} chars>`;
	return `"${s}"`;
}

/**
 * Format a bash command.
 * Shows the first line; if multi-line, appends how many more lines follow.
 * Truncates very long single lines.
 */
function fmtCmd(cmd: string, maxLen = 60): string {
	const lines = cmd
		.split("\n")
		.map((l) => l.trim())
		.filter((l) => l.length > 0);
	const first = lines[0] ?? "";
	const short = first.length > maxLen ? `${first.slice(0, maxLen - 3)}...` : first;
	if (lines.length > 1) return `${short} <+${lines.length - 1} lines>`;
	return short;
}

// ──────────────────────────────────────────────────────────────────────────────

export default function (pi: ExtensionAPI) {
	let verboseMode = true;
	const cwd = process.cwd();

	// ─── status badge ──────────────────────────────────────────────────────────

	const syncStatus = (ctx: { ui: { setStatus: (k: string, v: string | undefined) => void; theme: { fg: (c: string, t: string) => string } } }) => {
		ctx.ui.setStatus("verbose-tools", verboseMode ? ctx.ui.theme.fg("accent", "● verbose") : undefined);
	};

	pi.on("session_start", async (_event, ctx) => {
		syncStatus(ctx);
	});

	// ─── toggle command ────────────────────────────────────────────────────────

	pi.registerCommand("verbose-tools", {
		description: "Toggle verbose tool call rendering (teaching mode)",
		handler: async (_args, ctx) => {
			verboseMode = !verboseMode;
			syncStatus(ctx);
			ctx.ui.notify(verboseMode ? "Verbose tools: ON" : "Verbose tools: OFF", "info");
		},
	});

	// ─── BASH ──────────────────────────────────────────────────────────────────

	const origBash = createBashTool(cwd);
	pi.registerTool({
		...origBash,

		renderCall(args, theme, context) {
			if (!verboseMode) return origBash.renderCall?.(args, theme, context) ?? new Text(theme.fg("toolTitle", theme.bold("bash")), 0, 0);

			const parts = [theme.fg("accent", fmtCmd(args.command))];
			if (args.timeout) parts.push(theme.fg("dim", `timeout=${args.timeout}s`));

			return new Text(
				theme.fg("toolTitle", theme.bold("bash")) +
					theme.fg("muted", "(") +
					parts.join(theme.fg("dim", ", ")) +
					theme.fg("muted", ")"),
				0,
				0,
			);
		},

		renderResult(result, options, theme, context) {
			if (!verboseMode) return origBash.renderResult?.(result, options, theme, context) ?? new Text("", 0, 0);

			const content = result.content[0];
			const output = content?.type === "text" ? content.text : "";
			const details = result.details as BashToolDetails | undefined;

			// The bash tool appends "\nexit code: N" to its output
			const exitMatch = output.match(/\nexit code: (\d+)/);
			const exitCode = exitMatch ? parseInt(exitMatch[1]!, 10) : null;
			const outputLines = output
				.split("\n")
				.filter((l) => !l.startsWith("exit code:") && l.length > 0).length;

			let text = theme.fg("dim", "  → ");

			if (result.isError) {
				text += theme.fg("error", "error");
			} else if (exitCode === 0 || exitCode === null) {
				text += theme.fg("success", `${outputLines} lines`) + theme.fg("dim", " · exit 0");
			} else {
				const firstLine = output
					.split("\n")
					.find((l) => !l.startsWith("exit code:") && l.trim().length > 0);
				text += theme.fg("error", `exit ${exitCode}`);
				if (firstLine) text += theme.fg("dim", `: ${firstLine.slice(0, 60)}`);
			}

			if (details?.truncation?.truncated) {
				text += theme.fg("warning", " [truncated]");
			}

			return new Text(text, 0, 0);
		},
	});

	// ─── READ ──────────────────────────────────────────────────────────────────

	const origRead = createReadTool(cwd);
	pi.registerTool({
		...origRead,

		renderCall(args, theme, context) {
			if (!verboseMode) return origRead.renderCall?.(args, theme, context) ?? new Text(theme.fg("toolTitle", theme.bold("read")), 0, 0);

			const parts: string[] = [theme.fg("accent", args.path)];
			if (args.offset !== undefined) parts.push(theme.fg("dim", `offset=${args.offset}`));
			if (args.limit !== undefined) parts.push(theme.fg("dim", `limit=${args.limit}`));

			return new Text(
				theme.fg("toolTitle", theme.bold("read")) +
					theme.fg("muted", "(") +
					parts.join(theme.fg("dim", ", ")) +
					theme.fg("muted", ")"),
				0,
				0,
			);
		},

		renderResult(result, options, theme, context) {
			if (!verboseMode) return origRead.renderResult?.(result, options, theme, context) ?? new Text("", 0, 0);

			let text = theme.fg("dim", "  → ");

			if (result.isError) {
				const content = result.content[0];
				const msg = content?.type === "text" ? content.text.split("\n")[0] : "error";
				return new Text(text + theme.fg("error", msg ?? "error"), 0, 0);
			}

			const details = result.details as ReadToolDetails | undefined;
			const content = result.content[0];

			if (content?.type === "image") {
				text += theme.fg("success", "image");
			} else if (content?.type === "text") {
				if (details?.truncation?.truncated) {
					text +=
						theme.fg("success", `${details.truncation.outputLines} lines`) +
						theme.fg("warning", ` (truncated · ${details.truncation.totalLines} total)`);
				} else {
					const lineCount = content.text.split("\n").length;
					text += theme.fg("success", `${lineCount} lines`);
				}
			}

			return new Text(text, 0, 0);
		},
	});

	// ─── WRITE ─────────────────────────────────────────────────────────────────

	const origWrite = createWriteTool(cwd);
	pi.registerTool({
		...origWrite,

		renderCall(args, theme, context) {
			if (!verboseMode) return origWrite.renderCall?.(args, theme, context) ?? new Text(theme.fg("toolTitle", theme.bold("write")), 0, 0);

			const lineCount = args.content.split("\n").length;
			const contentStr =
				lineCount > 1
					? theme.fg("dim", `<${lineCount} lines>`)
					: theme.fg("dim", fmtStr(args.content));

			return new Text(
				theme.fg("toolTitle", theme.bold("write")) +
					theme.fg("muted", "(") +
					theme.fg("accent", args.path) +
					theme.fg("dim", ", ") +
					contentStr +
					theme.fg("muted", ")"),
				0,
				0,
			);
		},

		renderResult(result, options, theme, context) {
			if (!verboseMode) return origWrite.renderResult?.(result, options, theme, context) ?? new Text("", 0, 0);

			let text = theme.fg("dim", "  → ");

			if (result.isError) {
				const content = result.content[0];
				const msg = content?.type === "text" ? content.text.split("\n")[0] : "error";
				text += theme.fg("error", msg ?? "error");
			} else {
				text += theme.fg("success", "written");
			}

			return new Text(text, 0, 0);
		},
	});

	// ─── EDIT ──────────────────────────────────────────────────────────────────

	const origEdit = createEditTool(cwd);
	pi.registerTool({
		...origEdit,

		renderCall(args, theme, context) {
			if (!verboseMode) return origEdit.renderCall?.(args, theme, context) ?? new Text(theme.fg("toolTitle", theme.bold("edit")), 0, 0);

			const editCount = args.edits?.length ?? 1;
			const editStr = theme.fg("dim", editCount === 1 ? "<1 edit>" : `<${editCount} edits>`);

			return new Text(
				theme.fg("toolTitle", theme.bold("edit")) +
					theme.fg("muted", "(") +
					theme.fg("accent", args.path) +
					theme.fg("dim", ", ") +
					editStr +
					theme.fg("muted", ")"),
				0,
				0,
			);
		},

		renderResult(result, options, theme, context) {
			if (!verboseMode) return origEdit.renderResult?.(result, options, theme, context) ?? new Text("", 0, 0);

			let text = theme.fg("dim", "  → ");

			if (result.isError) {
				const content = result.content[0];
				const msg = content?.type === "text" ? content.text.split("\n")[0] : "error";
				return new Text(text + theme.fg("error", msg ?? "error"), 0, 0);
			}

			const details = result.details as EditToolDetails | undefined;
			if (details?.diff) {
				const diffLines = details.diff.split("\n");
				let additions = 0;
				let removals = 0;
				for (const line of diffLines) {
					if (line.startsWith("+") && !line.startsWith("+++")) additions++;
					if (line.startsWith("-") && !line.startsWith("---")) removals++;
				}
				text += theme.fg("success", `+${additions}`) + theme.fg("dim", " / ") + theme.fg("error", `-${removals}`);
			} else {
				text += theme.fg("success", "applied");
			}

			return new Text(text, 0, 0);
		},
	});

	// ─── GREP ──────────────────────────────────────────────────────────────────

	const origGrep = createGrepTool(cwd);
	pi.registerTool({
		...origGrep,

		renderCall(args, theme, context) {
			if (!verboseMode) return origGrep.renderCall?.(args, theme, context) ?? new Text(theme.fg("toolTitle", theme.bold("grep")), 0, 0);

			const parts: string[] = [theme.fg("accent", `"${args.pattern}"`)];
			if (args.path) parts.push(theme.fg("dim", args.path));
			if (args.glob) parts.push(theme.fg("dim", `--glob=${args.glob}`));
			if (args.ignoreCase) parts.push(theme.fg("dim", "-i"));
			if (args.literal) parts.push(theme.fg("dim", "--literal"));
			if (args.context) parts.push(theme.fg("dim", `-C${args.context}`));

			return new Text(
				theme.fg("toolTitle", theme.bold("grep")) +
					theme.fg("muted", "(") +
					parts.join(theme.fg("dim", ", ")) +
					theme.fg("muted", ")"),
				0,
				0,
			);
		},

		renderResult(result, options, theme, context) {
			if (!verboseMode) return origGrep.renderResult?.(result, options, theme, context) ?? new Text("", 0, 0);

			let text = theme.fg("dim", "  → ");

			if (result.isError) {
				const content = result.content[0];
				text += theme.fg("error", content?.type === "text" ? content.text.split("\n")[0] : "error");
				return new Text(text, 0, 0);
			}

			const details = result.details as GrepToolDetails | undefined;
			const content = result.content[0];
			const output = content?.type === "text" ? content.text.trim() : "";
			const matchLines = output.split("\n").filter((l) => l.trim().length > 0);

			if (matchLines.length === 0 || output === "No matches found") {
				text += theme.fg("muted", "no matches");
			} else {
				text += theme.fg("success", `${matchLines.length} matches`);
				if (details?.truncation?.truncated) text += theme.fg("warning", " [truncated]");
			}

			return new Text(text, 0, 0);
		},
	});

	// ─── FIND ──────────────────────────────────────────────────────────────────

	const origFind = createFindTool(cwd);
	pi.registerTool({
		...origFind,

		renderCall(args, theme, context) {
			if (!verboseMode) return origFind.renderCall?.(args, theme, context) ?? new Text(theme.fg("toolTitle", theme.bold("find")), 0, 0);

			const parts: string[] = [];
			if (args.path) parts.push(theme.fg("dim", args.path));
			parts.push(theme.fg("accent", `"${args.pattern}"`));
			if (args.limit) parts.push(theme.fg("dim", `--limit=${args.limit}`));

			return new Text(
				theme.fg("toolTitle", theme.bold("find")) +
					theme.fg("muted", "(") +
					parts.join(theme.fg("dim", ", ")) +
					theme.fg("muted", ")"),
				0,
				0,
			);
		},

		renderResult(result, options, theme, context) {
			if (!verboseMode) return origFind.renderResult?.(result, options, theme, context) ?? new Text("", 0, 0);

			let text = theme.fg("dim", "  → ");

			if (result.isError) {
				const content = result.content[0];
				text += theme.fg("error", content?.type === "text" ? content.text.split("\n")[0] : "error");
				return new Text(text, 0, 0);
			}

			const details = result.details as FindToolDetails | undefined;
			const content = result.content[0];
			const output = content?.type === "text" ? content.text.trim() : "";
			const entries = output.split("\n").filter((l) => l.trim().length > 0);

			text += theme.fg("success", `${entries.length} files`);
			if (details?.truncation?.truncated) text += theme.fg("warning", " [truncated]");

			return new Text(text, 0, 0);
		},
	});

	// ─── LS ────────────────────────────────────────────────────────────────────

	const origLs = createLsTool(cwd);
	pi.registerTool({
		...origLs,

		renderCall(args, theme, context) {
			if (!verboseMode) return origLs.renderCall?.(args, theme, context) ?? new Text(theme.fg("toolTitle", theme.bold("ls")), 0, 0);

			return new Text(
				theme.fg("toolTitle", theme.bold("ls")) +
					theme.fg("muted", "(") +
					theme.fg("dim", args.path ?? ".") +
					theme.fg("muted", ")"),
				0,
				0,
			);
		},

		renderResult(result, options, theme, context) {
			if (!verboseMode) return origLs.renderResult?.(result, options, theme, context) ?? new Text("", 0, 0);

			let text = theme.fg("dim", "  → ");

			if (result.isError) {
				const content = result.content[0];
				text += theme.fg("error", content?.type === "text" ? content.text.split("\n")[0] : "error");
				return new Text(text, 0, 0);
			}

			const details = result.details as LsToolDetails | undefined;
			const content = result.content[0];
			const output = content?.type === "text" ? content.text.trim() : "";
			const entries = output.split("\n").filter((l) => l.trim().length > 0);

			text += theme.fg("success", `${entries.length} entries`);
			if (details?.truncation?.truncated) text += theme.fg("warning", " [truncated]");

			return new Text(text, 0, 0);
		},
	});
}
