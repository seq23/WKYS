"use client";
import { useEffect, useMemo, useState } from "react";

export type Entry = {
  id: string;
  slug: string;
  title: string;
  tab: "workflow" | "industry_stack" | "mcp_local";
  status: "draft" | "published";
  summary: string;
  role_tags: string[];
  industry_tags: string[];
  tools_tags: string[];
  impact_badge: string;
  difficulty: string;
  source_url: string;
  source_author: string;
  gated_asset_key: string;
  related_slugs: string[];
};

const TABS = [
  { key: "workflow", label: "AI Workflows" },
  { key: "industry_stack", label: "Industry AI Stacks" },
  { key: "mcp_local", label: "MCP & Local Tools" },
] as const;

export function DirectoryHub({ entries }: { entries: Entry[] }) {
  const published = useMemo(() => entries.filter((e) => e.status === "published"), [entries]);
  const bySlug = useMemo(() => new Map(published.map((e) => [e.slug, e])), [published]);
  const [activeTab, setActiveTab] = useState<Entry["tab"]>("workflow");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Entry | null>(null);
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSelected(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return published.filter((item) => {
      if (item.tab !== activeTab) return false;
      if (!q) return true;
      return [item.title, item.summary, ...item.role_tags, ...item.industry_tags, ...item.tools_tags]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [published, activeTab, query]);

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || submitting) return;
    const endpoint = process.env.NEXT_PUBLIC_EMAIL_WEBHOOK_URL;
    if (!endpoint) {
      setStatus({ type: "err", msg: "Signup endpoint is not configured." });
      return;
    }
    setSubmitting(true);
    setStatus(null);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          email: email.trim(),
          entry_slug: selected.slug,
          gated_asset_key: selected.gated_asset_key,
          tab: selected.tab,
          source: "directory.wekeepyouspry.com",
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setStatus({ type: "ok", msg: "Sent. Check your inbox for the setup link." });
      setEmail("");
    } catch {
      setStatus({ type: "err", msg: "Could not send right now. Try again." });
    } finally {
      clearTimeout(timer);
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider">directory.wekeepyouspry.com</p>
          <h1 className="text-3xl font-bold">Operator AI Blueprint Directory</h1>
        </div>
        <a href="https://wekeepyouspry.com" className="rounded-lg bg-black px-4 py-2 text-sm font-medium text-white">
          Get Your SPRY AI Blueprint →
        </a>
      </header>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-2" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={activeTab === t.key}
              onClick={() => setActiveTab(t.key)}
              className={`rounded-md px-4 py-2 text-sm font-medium ${activeTab === t.key ? "bg-black text-white" : "border"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by role, HVAC, Claude Code..."
          className="w-72 rounded-md border px-3 py-2 text-sm"
        />
      </div>
      <section className="mt-8 grid gap-4 md:grid-cols-3">
        {filtered.map((item) => (
          <article key={item.id} className="flex flex-col justify-between rounded-xl border p-5">
            <div>
              <div className="flex items-center justify-between text-xs opacity-75">
                <span>{item.impact_badge}</span>
                <span>{item.difficulty}</span>
              </div>
              <h2 className="mt-2 text-lg font-semibold">{item.title}</h2>
              <p className="mt-2 text-sm opacity-80">{item.summary}</p>
              {item.related_slugs.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  {item.related_slugs.map((slug) => {
                    const rel = bySlug.get(slug);
                    if (!rel) return null;
                    return (
                      <button
                        key={slug}
                        type="button"
                        onClick={() => { setActiveTab(rel.tab); setSelected(rel); setStatus(null); }}
                        className="rounded border px-2 py-0.5 hover:bg-neutral-100"
                      >
                        Related: {rel.title}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="mt-5 flex items-center justify-between border-t pt-3">
              <button type="button" onClick={() => { setSelected(item); setStatus(null); }} className="text-sm font-semibold underline">
                Email Me Setup
              </button>
              <a href={item.source_url} target="_blank" rel="noreferrer" className="text-xs opacity-70 hover:underline">
                Source ({item.source_author})
              </a>
            </div>
          </article>
        ))}
      </section>
      {selected && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/50 p-4" onClick={() => setSelected(null)}>
          <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-xl bg-white p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold">{selected.title}</h3>
            <form onSubmit={handleUnlock} className="mt-4 space-y-3">
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" className="w-full rounded-md border px-3 py-2 text-sm" />
              <button type="submit" disabled={submitting} className="w-full rounded-md bg-black py-2 text-sm text-white disabled:opacity-50">
                {submitting ? "Sending..." : "Send Setup"}
              </button>
            </form>
            {status && <p className={`mt-2 text-xs ${status.type === "err" ? "text-red-700" : "text-emerald-700"}`}>{status.msg}</p>}
            <div className="mt-4 rounded-lg border p-3 text-xs">
              Want this wired to your team?{" "}
              <a href="https://wekeepyouspry.com" className="font-semibold underline">Explore the SPRY AI Blueprint →</a>
            </div>
            <button type="button" onClick={() => setSelected(null)} className="mt-4 text-xs opacity-70 underline">Close (Esc)</button>
          </div>
        </div>
      )}
    </main>
  );
}
