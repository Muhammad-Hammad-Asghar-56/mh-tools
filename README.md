# Repo Desk MCP App

This repository is also the **MH Tools Marketplace**. See [PLUGIN_GUIDE.md](./PLUGIN_GUIDE.md) for the repeatable steps to add more Codex and Claude Code plugins.

Repo Desk is a shared MCP App for Claude and Codex. It opens a single repository management page inside an MCP Apps compatible host. Users can list repositories for one owner, filter and select repositories, change selected visibility, delete selected repositories, and see per operation results.

## Requirements

- Node.js 22.6 or newer.
- GitHub personal access token entered in the UI. It is sent only for the current MCP tool request and is not stored by the server.
- Token access to the intended repositories. Listing needs repository metadata access; visibility and deletion need repository administration access.

## One command install

After the `mh-tools` npm package is published, users can run:

```bash
npx mh-tools install
```

The installer detects Claude Code and Codex, adds the GitHub marketplace, and installs Repo Desk in Claude Code. Codex currently requires one final selection in its Plugins Directory after the marketplace is added.

## Claude Code marketplace

Add this GitHub repository as a plugin marketplace in Claude Code:

```text
/plugin marketplace add Muhammad-Hammad-Asghar-56/mh-tools
/plugin install repo-desk@mh-tools-marketplace
```

If Claude Code requests dependencies, run `npm install` in this folder. Restart or reload the session after installation, then ask Claude to open Repo Desk.

## Codex local marketplace

In Codex, add the local marketplace directory at `D:\mh-tools-marketplace`, then install **Repo Desk** from the Plugins Directory. The catalog is `.agents/plugins/marketplace.json`. After installation, enable the plugin and restart Codex if it asks to reload plugin tools.

## Direct MCP config

For a manual MCP setup, use `node D:/mh-tools-marketplace/mcp-server.js` as a stdio server. The server reads the app files from this folder. Keep the plugin directory in place and run `npm install` here first.

## Security and destructive actions

The MCP server does not persist credentials. The app passes the token to GitHub operations through the MCP tool bridge. Deleting repositories is permanent; the app shows a confirmation before deleting selected repositories and records each GitHub result.

## Standalone preview

To preview the page outside an MCP host, run `npm run web` and open `http://127.0.0.1:8765`. In the standalone preview, the page calls GitHub directly from the browser.
