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
