---
name: repo-desk
description: Open the local Repo Desk page to review GitHub repositories, update visibility, or delete repositories with a visible operation log.
---

# Repo Desk

Use the `repo_desk` MCP App tool to open the in-conversation repository manager. It is a shared MCP App intended for Codex and Claude hosts that support MCP Apps.

The page requests a GitHub personal access token from the user, keeps it in page memory, and sends it through the MCP App bridge for each GitHub operation. The server does not persist it. Never ask the user to paste the token into chat or place it in files, shell history, logs, or source control.

The page lists repositories owned by the entered account. It supports repository search, row selection, bulk visibility changes, and deletion. The delete dialog offers **Yes, delete** and **Cancel request**; cancellation makes no GitHub request. Operations and GitHub responses appear in the activity trail.

Treat delete as irreversible and only proceed when the user explicitly requests deletion of the selected repository. Explain permission failures using GitHub's returned error without asking the user to expose their token.
