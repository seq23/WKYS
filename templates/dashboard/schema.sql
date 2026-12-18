-- Paste this into your D1 database's Console once (Workers & Pages -> D1 -> my-dashboard -> Console).
create table if not exists daily(
  day text primary key,          -- YYYY-MM-DD (UTC)
  totals text not null,          -- the day's totals as JSON: {"metric name": {"value": number, "source": "where it came from"}, ...}
  written_at text not null
);
