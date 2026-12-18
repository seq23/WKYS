import json
import sys
from pathlib import Path
from urllib.parse import urlparse

ALLOWED_TABS = {"workflow", "industry_stack", "mcp_local"}
ALLOWED_STATUSES = {"draft", "published"}
ALLOWED_DIFFICULTIES = {"Beginner", "Intermediate", "Technical"}
OUT = Path("apps/directory/data/entries.json")

ENTRIES = [
    {
        "id": "wf-01",
        "slug": "missed-call-sms-agent",
        "title": "Missed-Call SMS & Callback Qualification Agent",
        "tab": "workflow",
        "status": "published",
        "summary": "Texts missed callers in 15 seconds, captures job urgency, and books a callback slot.",
        "role_tags": ["Lead Gen", "Sales"],
        "industry_tags": ["HVAC", "Dental", "Legal"],
        "tools_tags": ["n8n", "Twilio", "Claude Code"],
        "impact_badge": "~7 hrs/wk",
        "difficulty": "Intermediate",
        "source_url": "https://docs.n8n.io/",
        "source_author": "n8n Workflow Docs",
        "gated_asset_key": "wf-missed-call-sms",
        "related_slugs": ["hvac-ai-stack", "offline-vault-mcp-connector"],
    },
    {
        "id": "wf-02",
        "slug": "inbox-triage-draft-loop",
        "title": "Client Inbox Triage & Proposal Draft Loop",
        "tab": "workflow",
        "status": "published",
        "summary": "Clusters inbound inquiries by deal size and prepares first-draft replies in your voice.",
        "role_tags": ["Ops", "Admin"],
        "industry_tags": ["Agencies", "Legal"],
        "tools_tags": ["Claude Code", "Gmail", "Local AI"],
        "impact_badge": "~5 hrs/wk",
        "difficulty": "Beginner",
        "source_url": "https://docs.anthropic.com/",
        "source_author": "Anthropic Docs",
        "gated_asset_key": "wf-inbox-triage",
        "related_slugs": ["gmail-drive-context-bridge"],
    },
    {
        "id": "hvac-ai-stack",
        "slug": "hvac-ai-stack",
        "title": "HVAC Dispatch, Quote & Review AI Stack",
        "tab": "industry_stack",
        "status": "published",
        "summary": "Pairs call-summary notes, automated estimate follow-ups, and post-job review requests.",
        "role_tags": ["Sales", "Ops"],
        "industry_tags": ["HVAC"],
        "tools_tags": ["Make", "Claude Code"],
        "impact_badge": "24/7 intake",
        "difficulty": "Intermediate",
        "source_url": "https://www.make.com/en/help",
        "source_author": "Make Help Center",
        "gated_asset_key": "stack-hvac-checklist",
        "related_slugs": ["missed-call-sms-agent"],
    },
    {
        "id": "offline-vault-mcp-connector",
        "slug": "offline-vault-mcp-connector",
        "title": "Local Vault & SOP Connector (Offline-First)",
        "tab": "mcp_local",
        "status": "published",
        "summary": "Exposes local SOPs, checklists, and reference docs to your agent without cloud uploads.",
        "role_tags": ["Ops", "Dev"],
        "industry_tags": ["Agencies", "Legal"],
        "tools_tags": ["Local AI", "Claude Code"],
        "impact_badge": "Zero cloud egress",
        "difficulty": "Technical",
        "source_url": "https://modelcontextprotocol.io/",
        "source_author": "MCP Spec",
        "gated_asset_key": "mcp-local-vault",
        "related_slugs": ["missed-call-sms-agent"],
    },
    {
        "id": "gmail-drive-context-bridge",
        "slug": "gmail-drive-context-bridge",
        "title": "Gmail + Drive Briefings Connector",
        "tab": "mcp_local",
        "status": "draft",
        "summary": "Pulls thread context and attached briefs before client calls or weekly standups.",
        "role_tags": ["Ops", "SEO"],
        "industry_tags": ["Agencies"],
        "tools_tags": ["Gmail", "Google Drive", "Claude Code"],
        "impact_badge": "~4 hrs/wk",
        "difficulty": "Intermediate",
        "source_url": "https://modelcontextprotocol.io/",
        "source_author": "MCP Spec",
        "gated_asset_key": "mcp-gmail-drive",
        "related_slugs": ["inbox-triage-draft-loop"],
    },
]

def valid_http_url(url: str) -> bool:
    p = urlparse(url)
    return p.scheme in {"https", "http"} and bool(p.netloc)

def validate(entries: list[dict]) -> list[str]:
    errs, seen_ids, seen_slugs = [], set(), set()
    slugs = {e.get("slug") for e in entries}
    for i, e in enumerate(entries):
        for req in ("id", "slug", "title", "tab", "status", "summary", "source_url", "gated_asset_key"):
            if not str(e.get(req) or "").strip():
                errs.append(f"[{i}] missing {req}")
        if e.get("id") in seen_ids:
            errs.append(f"[{i}] dup id: {e.get('id')}")
        if e.get("slug") in seen_slugs:
            errs.append(f"[{i}] dup slug: {e.get('slug')}")
        seen_ids.add(e.get("id"))
        seen_slugs.add(e.get("slug"))
        if e.get("tab") not in ALLOWED_TABS:
            errs.append(f"[{i}] bad tab: {e.get('tab')}")
        if e.get("status") not in ALLOWED_STATUSES:
            errs.append(f"[{i}] bad status: {e.get('status')}")
        if e.get("difficulty") not in ALLOWED_DIFFICULTIES:
            errs.append(f"[{i}] bad difficulty: {e.get('difficulty')}")
        if not valid_http_url(str(e.get("source_url") or "")):
            errs.append(f"[{i}] bad source_url: {e.get('source_url')}")
        for rel in e.get("related_slugs", []):
            if rel not in slugs:
                errs.append(f"[{i}] broken related_slug: {rel}")
    return errs

def main() -> int:
    errs = validate(ENTRIES)
    if errs:
        print("\n".join(errs), file=sys.stderr)
        return 1
    OUT.write_text(json.dumps(ENTRIES, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {len(ENTRIES)} entries -> {OUT}")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
