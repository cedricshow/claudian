# Claudian — Cedric's fork

A personal fork of [YishenTu/claudian](https://github.com/YishenTu/claudian), an
Obsidian plugin that embeds AI coding agents (Claude Code, Codex, Grok, Opencode,
Pi) in your vault. **All of the plugin's design and almost all of its code are
Yishen Tu's work.** Read the upstream README for what the plugin does and how to
use it.

This fork adds a small set of fixes and features that upstream has not taken yet.

## Install

The plugin id is `realclaudian`, not `claudian`. It does not collide with the
store version, so you do not need to disable that one.

1. Install [BRAT](https://github.com/TfTHacker/obsidian42-brat) from the
   community plugins.
2. BRAT → *Add beta plugin* → `cedricmd/claudian`.

Desktop only, same as upstream.

## What this fork changes

**Fixes**

- Codex never auto-enables the paid Fast service tier. Upstream still enables it,
  which spends money you did not ask to spend.
- The model label tells you which model a selection actually resolves to. The
  label could name a model the request did not use.
- A notice appears when the provider falls back to another model, instead of the
  UI staying silent.
- Display math scrolls sideways in a narrow pane instead of overflowing.
- Workflow settings strings are filled in for the nine non-English locales.

**Additions**

- A rate-limit gauge for the provider plan — the Anthropic 5-hour window and the
  Codex weekly window. Click to switch between them.
- Per-model context windows for Codex, read from `codex debug models`.
- Workflow guardrails: a cap on how many subagents one session may launch, and a
  confirmation before a run that would spend a large part of the plan.
- A default model setting for a new tab.
- `Switch to tab N` commands, so tabs take a hotkey.

Each change has a written spec, so it can be re-applied to a newer upstream
release rather than rebased blindly.

## Versions

This fork numbers its own releases. The number does not track upstream. The
current release states which upstream version it was forked from, and how far
upstream has been reviewed. `fork-state.json` in this repository holds the same
record.

## Upstream

Patches from this fork are offered upstream where they are general enough. The
goal is to carry less, not more.

## License

MIT, from upstream. See `LICENSE`.
