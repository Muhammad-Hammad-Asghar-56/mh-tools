import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { z } from "zod";

const root = dirname(fileURLToPath(import.meta.url));
const read = (name) => readFileSync(resolve(root, name), "utf8");
const html = read("index.html")
  .replace('<link rel="stylesheet" href="styles.css" />', `<style>${read("styles.css").replace(/@import[^;]+;/, "")}${read("bulk.css")}</style>`)
  .replace('<link rel="stylesheet" href="bulk.css" />', "")
  .replace('<script src="app.js"></script>', `<script>${read("app.js")}</script>`);

const server = new McpServer({ name: "repo-desk", version: "0.2.0" });
const resourceUri = "ui://repo-desk/main.html";

registerAppResource(server, "Repo Desk", resourceUri, {}, async () => ({
  contents: [{ uri: resourceUri, mimeType: RESOURCE_MIME_TYPE, text: html }],
}));

registerAppTool(server, "repo_desk", {
  title: "Open Repo Desk",
  description: "Open the interactive GitHub repository manager. Its UI can list owned repositories, change visibility, and delete selected repositories with explicit confirmation.",
  inputSchema: {
    action: z.enum(["open", "list", "visibility", "delete"]),
    token: z.string().optional().describe("GitHub token supplied by the Repo Desk UI for this request only."),
    owner: z.string().optional(),
    repository: z.string().optional(),
    private: z.boolean().optional(),
  },
  _meta: { ui: { resourceUri } },
}, async ({ action, token, owner, repository, private: makePrivate }) => {
  if (action === "open") return { content: [{ type: "text", text: "Repo Desk is ready. Enter a GitHub token in the app to load repositories." }], structuredContent: { action: "open" } };
  if (!token || !owner) return { isError: true, content: [{ type: "text", text: "A GitHub token and owner are required." }] };
  const request = async (url, options = {}) => {
    const response = await fetch(url, { ...options, headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`, "X-GitHub-Api-Version": "2022-11-28", ...(options.headers || {}) } });
    if (!response.ok) { let message = `${response.status} ${response.statusText}`; try { message = (await response.json()).message || message; } catch {} throw new Error(message); }
    return response.status === 204 ? null : response.json();
  };
  try {
    if (action === "list") {
      const repos = [];
      for (let page = 1; page <= 10; page++) {
        const batch = await request(`https://api.github.com/user/repos?visibility=all&affiliation=owner,collaborator,organization_member&per_page=100&page=${page}&sort=updated`);
        repos.push(...batch.filter(repo => repo.owner?.login?.toLowerCase() === owner.toLowerCase()));
        if (batch.length < 100) break;
      }
      return { content: [{ type: "text", text: `Loaded ${repos.length} repositories for ${owner}.` }], structuredContent: { repos } };
    }
    if (!repository || !repository.startsWith(`${owner}/`)) throw new Error("Repository must belong to the entered owner.");
    if (action === "visibility") {
      const repo = await request(`https://api.github.com/repos/${repository}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ private: Boolean(makePrivate) }) });
      return { content: [{ type: "text", text: `${repo.full_name} is now ${repo.private ? "private" : "public"}.` }], structuredContent: { repo } };
    }
    if (action === "delete") {
      await request(`https://api.github.com/repos/${repository}`, { method: "DELETE" });
      return { content: [{ type: "text", text: `Deleted ${repository}.` }], structuredContent: { repository, deleted: true } };
    }
    throw new Error("Unsupported action.");
  } catch (error) {
    return { isError: true, content: [{ type: "text", text: error instanceof Error ? error.message : String(error) }] };
  }
});

await server.connect(new StdioServerTransport());
