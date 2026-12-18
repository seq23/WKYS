(async () => {
  const res = await fetch("/apps/directory/data/entries.json");
  if (!res.ok) return;
  const entries = (await res.json()).filter((e) => e.status === "published");
  const root = document.getElementById("wkys-directory-root");
  if (!root) return;

  let activeTab = "workflow";
  let query = "";

  const tabs = [
    ["workflow", "AI Workflows"],
    ["industry_stack", "Industry AI Stacks"],
    ["mcp_local", "MCP & Local Tools"],
  ];

  function render() {
    const q = query.trim().toLowerCase();
    const items = entries.filter((item) => {
      if (item.tab !== activeTab) return false;
      if (!q) return true;
      return [item.title, item.summary, ...(item.role_tags || []), ...(item.industry_tags || []), ...(item.tools_tags || [])]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });

    root.innerHTML = `
      <div class="flex flex-wrap gap-2 mb-4">
        ${tabs.map(([k, label]) => `<button type="button" data-tab="${k}" class="px-3 py-1.5 border rounded ${activeTab === k ? "bg-black text-white" : ""}">${label}</button>`).join("")}
        <input id="dir-search" type="search" value="${query.replace(/"/g, "&quot;")}" placeholder="Filter role, HVAC, Claude Code..." class="border rounded px-3 py-1.5 ml-auto" />
      </div>
      <div class="grid gap-4 md:grid-cols-3">
        ${items.map((item) => `
          <article class="border rounded-lg p-4 flex flex-col justify-between">
            <div>
              <div class="text-xs opacity-70 flex justify-between"><span>${item.impact_badge || ""}</span><span>${item.difficulty || ""}</span></div>
              <h2 class="font-semibold text-base mt-1">${item.title}</h2>
              <p class="text-sm mt-1 opacity-85">${item.summary}</p>
            </div>
            <div class="mt-4 pt-2 border-t flex items-center justify-between text-xs">
              <a href="https://wekeepyouspry.com" class="underline font-semibold">SPRY AI Blueprint →</a>
              <a href="${item.source_url}" target="_blank" rel="noreferrer" class="underline opacity-75">${item.source_author || "Source"}</a>
            </div>
          </article>
        `).join("")}
      </div>
    `;

    root.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTab = btn.getAttribute("data-tab");
        render();
      });
    });
    const search = document.getElementById("dir-search");
    if (search) {
      search.addEventListener("input", (e) => {
        query = e.target.value;
        render();
      });
    }
  }

  render();
})();

(() => {
  const endpoint = window.WKYS_EMAIL_WEBHOOK_URL || "";
  document.addEventListener("click", (ev) => {
    const card = ev.target.closest("article");
    if (!card || !ev.target.closest("a[href='https://wekeepyouspry.com']")) return;
    const title = card.querySelector("h2")?.textContent?.trim() || "Blueprint";
    const existing = document.getElementById("wkys-email-modal");
    if (existing) existing.remove();
    const wrap = document.createElement("div");
    wrap.id = "wkys-email-modal";
    wrap.setAttribute("data-email-modal", "1");
    wrap.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:16px;z-index:50";
    wrap.innerHTML = '<div style="background:#fff;padding:20px;border-radius:10px;max-width:420px;width:100%"><h3 style="margin:0 0 8px">Email me: ' + title.replace(/</g,"&lt;") + '</h3><form id="wkys-email-form"><input type="email" required placeholder="you@company.com" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:6px;margin-bottom:10px"/><button type="submit" style="padding:8px 14px;background:#000;color:#fff;border:0;border-radius:6px">Send Setup</button></form><p id="wkys-email-status" style="font-size:12px;margin-top:8px"></p><button type="button" id="wkys-email-close" style="margin-top:8px;font-size:12px;text-decoration:underline;background:none;border:0">Close</button></div>';
    document.body.appendChild(wrap);
    wrap.querySelector("#wkys-email-close").onclick = () => wrap.remove();
    wrap.querySelector("#wkys-email-form").onsubmit = async (e) => {
      e.preventDefault();
      const email = wrap.querySelector("input[type=email]").value.trim();
      const status = wrap.querySelector("#wkys-email-status");
      if (!endpoint) { status.textContent = "Webhook URL not set yet."; return; }
      status.textContent = "Sending...";
      try {
        const r = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, title, source: "directory.wekeepyouspry.com" }) });
        status.textContent = r.ok ? "Sent. Check your inbox." : "Error " + r.status;
      } catch { status.textContent = "Network error."; }
    };
  });
})();
