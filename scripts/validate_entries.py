import json, sys
from pathlib import Path
from urllib.parse import urlparse

ALLOWED_TABS = {"workflow", "industry_stack", "mcp_local"}
ALLOWED_STATUSES = {"draft", "published"}
ALLOWED_DIFFICULTIES = {"Beginner", "Intermediate", "Technical"}

def valid_http_url(u: str) -> bool:
    p = urlparse(u)
    return p.scheme in {"https", "http"} and bool(p.netloc)

def main() -> int:
    path = Path(sys.argv[1] if len(sys.argv) > 1 else "apps/directory/data/entries.json")
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, list) or not data:
        print("entries.json must be non-empty list", file=sys.stderr)
        return 1
    errs, seen_ids, seen_slugs = [], set(), set()
    slugs = {e.get("slug") for e in data}
    for i, e in enumerate(data):
        for req in ("id", "slug", "title", "tab", "status", "summary", "source_url", "gated_asset_key"):
            if not str(e.get(req) or "").strip():
                errs.append(f"[{i}] missing {req}")
        if e.get("id") in seen_ids or e.get("slug") in seen_slugs:
            errs.append(f"[{i}] duplicate id/slug")
        seen_ids.add(e.get("id"))
        seen_slugs.add(e.get("slug"))
        if e.get("tab") not in ALLOWED_TABS or e.get("status") not in ALLOWED_STATUSES or e.get("difficulty") not in ALLOWED_DIFFICULTIES:
            errs.append(f"[{i}] invalid enum")
        if not valid_http_url(str(e.get("source_url") or "")):
            errs.append(f"[{i}] invalid source_url")
        for rel in e.get("related_slugs", []):
            if rel not in slugs:
                errs.append(f"[{i}] broken related_slug: {rel}")
    if errs:
        print("\n".join(errs), file=sys.stderr)
        return 1
    print(f"OK: {len(data)} entries")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
