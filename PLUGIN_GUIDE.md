# Add plugins and tools to MH Tools Marketplace

This repository is a local marketplace for reusable tools. Repo Desk is the first plugin. The root marketplace catalogs support Codex and Claude Code, and each plugin can bundle a skill, an MCP server, an MCP App UI, or a combination.

## Repository layout

```text
.
├── .agents/plugins/marketplace.json   # Codex local marketplace catalog
├── .claude-plugin/marketplace.json    # Claude Code marketplace catalog
├── plugin.json                        # Current root plugin manifest
├── mcp.json                           # Portable Codex MCP server config
├── .mcp.json                          # Claude Code MCP server config
├── mcp-server.js                      # Repo Desk MCP server and app resource
├── index.html, app.js, styles.css     # Repo Desk app UI
├── skills/repo-desk/SKILL.md          # Optional agent workflow
└── plugins/<next-plugin>/             # Put future plugins here
```

The first plugin currently lives at the repository root so the marketplace can install it with `./`. For the next plugin, use a dedicated folder such as `plugins/my-tool/` with its own manifest, `.mcp.json`/`mcp.json`, and skills. Then add an entry with `./plugins/my-tool` to both marketplace catalogs.

## Add a skill-only plugin

1. Create `plugins/my-skill/plugin.json` with a unique kebab-case name, version, and description.
2. Add `plugins/my-skill/skills/<skill-name>/SKILL.md` with YAML frontmatter containing `name` and `description`.
3. Add the plugin to `.agents/plugins/marketplace.json` using a local `source.path` and to `.claude-plugin/marketplace.json` using a relative `source` path.
4. Validate the JSON and install from both local catalogs.

## Add an MCP server

1. Build a standalone MCP server in the plugin folder and expose clearly named tools with narrow input schemas.
2. Add `mcp.json` for Codex and `.mcp.json` for Claude Code. Use stdio for a local server and reference files through the host’s plugin-root variable.
3. Keep credentials out of manifests, source files, marketplace JSON, command arguments, and logs. Prefer OAuth or host-provided credentials. If a UI must ask for a token, keep it in page memory and send it only for the required operation.
4. Add an MCP App resource when users need an interactive interface. Use the MCP Apps bridge to call the server’s tools so the same app can run in compatible hosts.
5. Add a skill only when it helps the model decide when or how to use the tool.

## Add a plugin to both catalogs

For Codex, edit `.agents/plugins/marketplace.json` and add:

```json
{
  "name": "my-tool",
  "source": { "source": "local", "path": "./plugins/my-tool" },
  "policy": { "installation": "AVAILABLE", "authentication": "ON_INSTALL" },
  "category": "Developer tools"
}
```

For Claude Code, edit `.claude-plugin/marketplace.json` and add:

```json
{
  "name": "my-tool",
  "source": "./plugins/my-tool",
  "description": "One sentence about what the plugin does."
}
```

Keep both marketplace entries pointed at the same plugin directory so behavior and versions stay aligned.

## Install and update locally

In Codex, add this repository as a local marketplace in the Plugins Directory, install the plugin, and reload tools if requested. For Claude Code, run:

```text
/plugin marketplace add D:/mh-tools-marketplace
/plugin install repo-desk@mh-tools-marketplace
```

Use the plugin’s own name for later plugins. After changing files, restart/reload the host or refresh the local marketplace to pick up the new version.

## Add a one command npm installer

Use a small npm package as the front door, following the `npx impeccable install` pattern:

1. Give the package a public npm name, a `bin` entry, and an installer script. Keep the installer small; the GitHub repository remains the source of the marketplace catalog.
2. In the installer, detect provider CLIs and run their marketplace commands. For Codex, use `codex plugin marketplace add owner/repo`. For Claude Code, add the marketplace and install `<plugin>@<marketplace>`.
3. Point marketplace plugin sources at the published npm package so hosts fetch the plugin package and its dependencies without users cloning the repository.
4. Test the package with `npm pack --dry-run`, publish a version with `npm publish --access public`, then verify a fresh `npx <package> install` on a machine that has the target CLI.

Publishing needs an npm account authorized on the publishing machine. Do not put an npm token in the repository or installer.

## Before sharing a plugin

- Include install steps and the required runtime in the plugin README.
- Check the target host’s supported MCP transport and MCP Apps UI support.
- Keep tool permissions narrow and destructive actions clearly confirmed.
- Never commit personal tokens, `.env` files, local caches, or `node_modules`.
- Check JSON, source syntax, and the host’s plugin validation before release.
