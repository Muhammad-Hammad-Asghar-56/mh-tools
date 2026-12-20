(() => {
  const $ = (selector) => document.querySelector(selector);
  const state = { token: "", owner: "", repos: [], busy: false, deleting: null, selected: new Set() };
  const headers = () => ({ Accept: "application/vnd.github+json", Authorization: `Bearer ${state.token}`, "X-GitHub-Api-Version": "2022-11-28" });
  const log = (message, kind = "info", detail = "") => {
    const empty = $("#log .log-empty"); if (empty) empty.remove();
    const row = document.createElement("div"); row.className = `log-row ${kind}`;
    const time = document.createElement("time"); time.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const mark = document.createElement("i"); mark.className = "log-mark";
    const content = document.createElement("div"); content.className = "log-message"; content.append(document.createTextNode(message));
    if (detail) { const sub = document.createElement("small"); sub.className = "log-detail"; sub.textContent = detail; content.append(sub); }
    row.append(time, mark, content); $("#log").prepend(row);
  };
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);

  async function request(url, options = {}) {
    if (window.parent !== window) {
      const action = url.includes("/user/repos?") ? "list" : options.method === "DELETE" ? "delete" : "visibility";
      const match = url.match(/\/repos\/([^?]+)/);
      const body = options.body ? JSON.parse(options.body) : {};
      const response = await callMcpTool({ action, token: state.token, owner: state.owner, ...(match ? { repository: decodeURIComponent(match[1]) } : {}), ...(typeof body.private === "boolean" ? { private: body.private } : {}) });
      if (response?.isError) throw new Error(response.content?.map(item => item.text || "").join(" ") || "MCP operation failed");
      const data = response?.structuredContent || {};
      if (action === "list") return data.repos || [];
      return data.repo || data;
    }
    const response = await fetch(url, { ...options, headers: { ...headers(), ...(options.headers || {}) } });
    if (!response.ok) {
      let message = `${response.status} ${response.statusText}`;
      try { const body = await response.json(); message = body.message || message; } catch {}
      throw new Error(message);
    }
    return response.status === 204 ? null : response.json();
  }

  let rpcId = 0;
  const pending = new Map();
  const rpcNotify = (method, params) => window.parent.postMessage({ jsonrpc: "2.0", method, params }, "*");
  const rpcRequest = (method, params) => new Promise((resolve, reject) => {
    const id = ++rpcId; pending.set(id, { resolve, reject });
    window.parent.postMessage({ jsonrpc: "2.0", id, method, params }, "*");
  });
  window.addEventListener("message", event => {
    if (event.source !== window.parent || event.data?.jsonrpc !== "2.0" || typeof event.data.id !== "number") return;
    const request = pending.get(event.data.id); if (!request) return; pending.delete(event.data.id);
    if (event.data.error) request.reject(new Error(event.data.error.message || "MCP App request failed")); else request.resolve(event.data.result);
  });
  const bridgeReady = window.parent === window ? Promise.resolve() : rpcRequest("ui/initialize", { appInfo: { name: "repo-desk", version: "0.2.0" }, appCapabilities: {}, protocolVersion: "2026-01-26" }).then(() => rpcNotify("ui/notifications/initialized", {}));
  async function callMcpTool(args) { await bridgeReady; return rpcRequest("tools/call", { name: "repo_desk", arguments: args }); }

  async function fetchRepos() {
    setBusy(true); log(`Fetching repositories for ${state.owner}…`, "pending");
    try {
      const repos = [];
      for (let page = 1; page <= 10; page++) {
        const batch = await request(`https://api.github.com/user/repos?visibility=all&affiliation=owner,collaborator,organization_member&per_page=100&page=${page}&sort=updated`);
        repos.push(...batch.filter(repo => repo.owner?.login?.toLowerCase() === state.owner.toLowerCase()));
        if (batch.length < 100) break;
      }
      state.repos = repos; state.selected.clear(); $("#workspace").classList.remove("hidden"); renderRepos();
      log(`Loaded ${repos.length} repositories.`, "success", `Owner filter: ${state.owner}`);
    } catch (error) { log(`Repository fetch failed: ${error.message}`, "error"); }
    finally { setBusy(false); }
  }

  function renderRepos() {
    const query = $("#search").value.trim().toLowerCase();
    const filtered = state.repos.filter(repo => `${repo.name} ${repo.description || ""} ${repo.language || ""}`.toLowerCase().includes(query));
    $("#repoCount").textContent = `${filtered.length} / ${state.repos.length}`;
    $("#empty").classList.toggle("hidden", filtered.length !== 0);
    $("#repoRows").innerHTML = filtered.map(repo => `<tr>
      <td class="row-check"><input type="checkbox" aria-label="Select ${escapeHtml(repo.full_name)}" data-select-repo="${escapeHtml(repo.full_name)}" ${state.selected.has(repo.full_name) ? "checked" : ""}></td>
      <td><a class="repo-name" href="${escapeHtml(repo.html_url)}" target="_blank" rel="noreferrer">${escapeHtml(repo.name)} ↗</a><small class="repo-sub">${escapeHtml(repo.full_name)}</small></td>
      <td class="description">${repo.description ? escapeHtml(repo.description) : '<span class="muted">No description</span>'}</td>
      <td class="language">${escapeHtml(repo.language || "—")}</td>
      <td><span class="badge ${repo.private ? "private" : ""}">${repo.private ? "PRIVATE" : "PUBLIC"}</span></td>
      <td class="actions"><button data-action="visibility" data-repo="${escapeHtml(repo.full_name)}">Make ${repo.private ? "public" : "private"}</button><button class="delete-link" data-action="delete" data-repo="${escapeHtml(repo.full_name)}">Delete</button></td>
    </tr>`).join("");
    $("#repoRows").querySelectorAll("button").forEach(button => button.disabled = state.busy);
    $("#repoRows").querySelectorAll("input[data-select-repo]").forEach(input => input.disabled = state.busy);
    const selectedVisible = filtered.filter(repo => state.selected.has(repo.full_name)).length;
    $("#selectAll").checked = filtered.length > 0 && selectedVisible === filtered.length;
    $("#selectAll").indeterminate = selectedVisible > 0 && selectedVisible < filtered.length;
    $("#selectedCount").textContent = `${state.selected.size} selected`;
    $("#changeVisibility").disabled = state.busy || state.selected.size === 0;
    $("#deleteSelected").disabled = state.busy || state.selected.size === 0;
  }

  async function changeVisibility(repo) {
    const makePrivate = !repo.private;
    setBusy(true); log(`Changing ${repo.full_name} to ${makePrivate ? "private" : "public"}…`, "pending");
    try {
      const updated = await request(`https://api.github.com/repos/${repo.full_name}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ private: makePrivate }) });
      state.repos = state.repos.map(item => item.full_name === updated.full_name ? updated : item); renderRepos();
      log(`${updated.full_name} is now ${updated.private ? "private" : "public"}.`, "success", "GitHub returned 200 OK");
    } catch (error) { log(`Visibility change failed for ${repo.full_name}.`, "error", error.message); }
    finally { setBusy(false); }
  }

  function openDelete(repo) {
    state.deleting = repo; $("#deleteWarning").textContent = `${repo.full_name}, including its source history, issues, releases, and settings, will be deleted from GitHub.`;
    $("#deleteDialog").showModal(); $("#confirmDelete").focus();
  }

  async function deleteRepo() {
    const repo = state.deleting; if (!repo) return;
    $("#deleteDialog").close(); setBusy(true); log(`Deleting ${repo.full_name}…`, "pending");
    try {
      await request(`https://api.github.com/repos/${repo.full_name}`, { method: "DELETE" });
      state.repos = state.repos.filter(item => item.full_name !== repo.full_name); renderRepos();
      log(`Deleted ${repo.full_name}.`, "success", "GitHub returned 204 No Content");
    } catch (error) { log(`Delete failed for ${repo.full_name}.`, "error", error.message); }
    finally { state.deleting = null; setBusy(false); }
  }

  async function changeSelectedVisibility() {
    const targetPrivate = $("#visibilityTarget").value === "private";
    const selected = state.repos.filter(repo => state.selected.has(repo.full_name) && repo.private !== targetPrivate);
    if (!selected.length) { log(`No selected repositories need to become ${targetPrivate ? "private" : "public"}.`, "info"); return; }
    if (!window.confirm(`Change visibility to ${targetPrivate ? "private" : "public"} for ${selected.length} selected repositories?`)) return;
    setBusy(true); log(`Changing visibility for ${selected.length} selected repositories…`, "pending");
    let succeeded = 0;
    for (const repo of selected) {
      try {
        const updated = await request(`https://api.github.com/repos/${repo.full_name}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ private: targetPrivate }) });
        state.repos = state.repos.map(item => item.full_name === updated.full_name ? updated : item); succeeded++;
        log(`${updated.full_name} is now ${updated.private ? "private" : "public"}.`, "success", "GitHub returned 200 OK");
      } catch (error) { log(`Visibility change failed for ${repo.full_name}.`, "error", error.message); }
    }
    renderRepos(); log(`Visibility update finished: ${succeeded} of ${selected.length} changed.`, succeeded === selected.length ? "success" : "error"); setBusy(false);
  }

  function confirmBulkDelete() {
    const selected = state.repos.filter(repo => state.selected.has(repo.full_name));
    if (!selected.length) return;
    const names = selected.map(repo => repo.full_name).join("\n");
    if (!window.confirm(`Permanently delete these ${selected.length} repositories?\n\n${names}\n\nThis cannot be undone.`)) { log(`Bulk delete request for ${selected.length} repositories discarded.`, "info"); return; }
    void (async () => {
      setBusy(true); log(`Deleting ${selected.length} selected repositories…`, "pending"); let succeeded = 0;
      for (const repo of selected) {
        try { await request(`https://api.github.com/repos/${repo.full_name}`, { method: "DELETE" }); state.repos = state.repos.filter(item => item.full_name !== repo.full_name); state.selected.delete(repo.full_name); succeeded++; log(`Deleted ${repo.full_name}.`, "success", "GitHub returned 204 No Content"); }
        catch (error) { log(`Delete failed for ${repo.full_name}.`, "error", error.message); }
      }
      renderRepos(); log(`Delete operation finished: ${succeeded} of ${selected.length} deleted.`, succeeded === selected.length ? "success" : "error"); setBusy(false);
    })();
  }

  function setBusy(busy) { state.busy = busy; $("#connectButton").disabled = busy; $("#refresh").disabled = busy; if (state.repos.length) renderRepos(); }
  function disconnect() { state.token = ""; state.repos = []; $("#token").value = ""; $("#workspace").classList.add("hidden"); $("#sessionLabel").textContent = "SESSION ONLY"; log("Disconnected. Token cleared from page memory.", "success"); }

  $("#connectForm").addEventListener("submit", event => {
    event.preventDefault(); state.token = $("#token").value.trim(); state.owner = $("#owner").value.trim();
    if (!state.token || !state.owner) return;
    $("#sessionLabel").textContent = `CONNECTED · ${state.owner.toUpperCase()}`; fetchRepos();
  });
  $("#toggleToken").addEventListener("click", () => { const field = $("#token"); field.type = field.type === "password" ? "text" : "password"; $("#toggleToken").textContent = field.type === "password" ? "SHOW" : "HIDE"; });
  $("#search").addEventListener("input", renderRepos);
  $("#repoRows").addEventListener("click", event => {
    const button = event.target.closest("button[data-action]"); if (!button || state.busy) return;
    const repo = state.repos.find(item => item.full_name === button.dataset.repo); if (!repo) return;
    if (button.dataset.action === "visibility") void changeVisibility(repo); else openDelete(repo);
  });
  $("#repoRows").addEventListener("change", event => {
    const input = event.target.closest("input[data-select-repo]"); if (!input) return;
    if (input.checked) state.selected.add(input.dataset.selectRepo); else state.selected.delete(input.dataset.selectRepo);
    renderRepos();
  });
  $("#selectAll").addEventListener("change", event => {
    const query = $("#search").value.trim().toLowerCase();
    const visible = state.repos.filter(repo => `${repo.name} ${repo.description || ""} ${repo.language || ""}`.toLowerCase().includes(query));
    for (const repo of visible) { if (event.target.checked) state.selected.add(repo.full_name); else state.selected.delete(repo.full_name); }
    renderRepos();
  });
  $("#changeVisibility").addEventListener("click", changeSelectedVisibility);
  $("#deleteSelected").addEventListener("click", confirmBulkDelete);
  $("#refresh").addEventListener("click", fetchRepos); $("#disconnect").addEventListener("click", disconnect);
  $("#confirmDelete").addEventListener("click", event => { event.preventDefault(); void deleteRepo(); });
  $("#cancelDelete").addEventListener("click", () => { log(`Delete request for ${state.deleting?.full_name || "repository"} discarded.`, "info"); state.deleting = null; });
  $("#clearLog").addEventListener("click", () => { $("#log").innerHTML = '<div class="log-empty">Activity trail cleared.</div>'; });
  window.addEventListener("pagehide", () => { state.token = ""; });
})();
