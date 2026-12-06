# Claudian — Cedric's fork

A personal fork of [YishenTu/claudian](https://github.com/YishenTu/claudian), an
Obsidian plugin that embeds AI coding agents (Claude Code, Codex, and others) in
your vault. **All of the plugin's design and almost all of its code are Yishen
Tu's work.** Read the upstream README for what the plugin does and how to use it.

This fork is upstream 2.3.52 plus a small set of changes that upstream has not
taken.

## Install

1. Install [BRAT](https://github.com/TfTHacker/obsidian42-brat) from the
   community plugins.
2. BRAT → *Add beta plugin* → `cedricshow/claudian`.

The plugin id is `realclaudian`, the same id as the store version. Install this
fork **or** the store version, not both. Do not update the plugin from
Obsidian's community plugin list: that replaces the fork with the store build.
BRAT keeps the fork up to date.

Requirements, same as upstream:

- Obsidian v1.13.0+
- Desktop only

## What this fork changes

**Fixes**

- Codex never sends a paid service tier (Fast, Ultrafast) that you did not
  choose. Upstream falls back to the model's catalog default, which can be a
  paid tier.
- Display equations scroll horizontally in a narrow sidebar instead of being
  cut off.

**Features**

- A notice appears in the chat when a different model answers than the one you
  selected (for example, a safety filter moves a turn from Fable to Opus), and
  another notice when your selection answers again.
- *Model for new tabs* (Claude settings): new blank tabs open on the model you
  pick. *Last used* keeps upstream's behavior.
- `Switch to tab 1` … `Switch to tab 5` commands. Bind them in
  *Settings → Hotkeys*.

**Build**

- A dev build copies into the plugin folder named by the `id` in
  `manifest.json`.

## Versions

The fork numbers its own releases (3.x). The numbers do not follow upstream.
`fork-state.json` records the upstream base and the last upstream release that
was reviewed.

## License

Same as upstream (MIT). See `LICENSE`.
