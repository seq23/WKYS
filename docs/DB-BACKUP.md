# WKYS database backup

The Supabase free plan keeps no backups of its own, so WKYS backs up its own production database.

## Where backups live and how long

- **Where:** Cloudflare R2 bucket `wkys-db-backups` on the Cloudflare account WKYS already uses. Only backups go in it, named `wkys-db/<UTC date and time>.tar.gz.age`.
- **What:** Supabase's documented logical backup (`supabase db dump`: roles, schema, data; storage files are not in the database and are not included), plus a manifest with each table's row count and each file's SHA-256.
- **Encrypted before upload:** the bundle is encrypted with [age](https://github.com/FiloSottile/age) on the runner, before it leaves. The nightly job holds only the public recipient key and cannot decrypt anything.
- **How long:** the bucket's lifecycle rule `wkys-db-delete-within-7-days` deletes each object at 6 days old. R2 removes an expired object within 24 hours, so no backup is kept longer than 7 days. Within 7 days of a deletion, an order's answers are gone from every backup too.
- **Never sent anywhere else:** no model, no other provider. Workflow logs show table names and counts only, never row contents.

## Jobs (`.github/workflows/db-backup.yml`, GitHub Actions)

GitHub cron runs on UTC and ignores daylight saving time. The Central times below are CST; during CDT each job runs one hour later on the Central clock.

| Job | When (Central, CST) | What it proves |
|---|---|---|
| backup | daily 02:30 | dump → encrypt → upload → the object is in the bucket at full size and is the newest one. Fails by name: `DB_BACKUP_EMPTY`, `DB_BACKUP_INCOMPLETE` (fewer than 90 tables, or the order tables missing), `DB_BACKUP_DUMP_FAILED`, `DB_BACKUP_NOT_ENCRYPTED`, `DB_BACKUP_TOO_SMALL`, `DB_BACKUP_UPLOAD_FAILED`, `DB_BACKUP_SECRET_MISSING` / `DB_BACKUP_KEY_MISSING`. Nothing is uploaded after a failed dump or seal. |
| backup (start of run) | daily 02:30 | the previous backup is under 26 hours old, else `DB_BACKUP_MISSED_NIGHT` (or `DB_BACKUP_NONE_FOUND`). Tonight's backup is still taken first, then the run fails. |
| watch | daily 08:40 | the newest backup is under 26 hours old: catches a night when the backup job never started. |
| drill | 05:00 on the 1st | downloads the newest backup, decrypts it, restores it into a throwaway local Supabase on the runner, checks every table's row count against the manifest (`DB_RESTORE_MISMATCH`, `DB_RESTORE_EMPTY`), runs the restore guard (`public.spry_restore_gate`, which must answer `repurged` on a new cluster) and the deletion routine, which must leave nothing due (`DB_RESTORE_NOT_ERASED`). The drill job never receives the production connection. |
| rehearsal | every PR that changes these files | the whole path with the real tools and no secrets: a local Supabase with every migration and TEST rows as the source, an rclone S3 server standing in for R2, a throwaway age key. |

A red run is the alert: GitHub emails the failure, and the Boss OS CI sweep reads the newest run of each workflow on main.

One failure no job here can catch: GitHub turns off scheduled workflows in a public repo after 60 days with no commits, and then no run happens at all. The outside check for that is the Boss OS schedule manifest entry `wkys-db-backup`, which watches for the runs.

## Restore (a real loss)

1. Create the new Supabase project (or use the recovered one). Do not open checkout or the portal yet.
2. Download the newest object from `wkys-db-backups` (the R2 key pair is in the vault).
3. Decrypt it: put the vault's `WKYS_DB_BACKUP_AGE_IDENTITY` in a file only you can read, then run `age -d -i <that file> -o bundle.tar.gz <object>` and `tar -xzf bundle.tar.gz`. Delete the identity file.
4. Restore, as Supabase documents: `psql --single-transaction -v ON_ERROR_STOP=1 -f roles.sql -f schema.sql -c 'SET session_replication_role = replica' -f data.sql "<new connection string>"`.
5. Before anything is served, call `select public.spry_restore_gate();` once the deletion routine is applied (it re-erases orders deleted after the backup), then run the daily retention tick. Compare row counts with `manifest.json`.
6. Storage files are not in the backup. Delivered files are deleted at 14 days anyway; tell any buyer inside their window to download again.

## Who holds the key

- age identity (decrypts): vault `WKYS_DB_BACKUP_AGE_IDENTITY`, repo secret of the same name (the drill only).
- age recipient (encrypts, public): vault and repo secret `WKYS_DB_BACKUP_AGE_RECIPIENT`.
- R2 key scoped to this bucket only: `WKYS_DB_BACKUP_R2_ACCESS_KEY_ID`, `WKYS_DB_BACKUP_R2_SECRET_ACCESS_KEY`.
- Production connection (session pooler, IPv4): `WKYS_DB_BACKUP_DB_URL`.

## Setup (once)

1. Bucket, lifecycle and bucket key: `cd ~/GitHub/boss-os && npm run -s vault:run -- node ~/GitHub/WKYS/scripts/ops/db-backup-bucket.mjs`. The calling token (`CLOUDFLARE_WKYS_API_TOKEN`) needs Account > Workers R2 Storage > Edit and Account > Account API Tokens > Edit. The script reads the lifecycle rule back and saves the key pair to the vault and repo secrets through stdin.
2. The production connection: the session-pooler string for the read-only login `wkys_backup` (`login`, `pg_read_all_data`, `bypassrls` so the dump reads past row-level security, `default_transaction_read_only=on`, connection limit 3): `postgresql://wkys_backup.lbjpyzdeialdzookrcyy:<password>@aws-0-us-east-2.pooler.supabase.com:5432/postgres`. That login may not switch to the `postgres` role, so the job takes the Supabase CLI's printed dump script (`--dry-run`) and runs it without its `--role "postgres"` line, in the `postgres:17` client image. The direct host is IPv6-only, and GitHub runners have no IPv6. Save it with `vault:set` and `gh secret set WKYS_DB_BACKUP_DB_URL --repo seq23/WKYS`, both reading stdin.
3. First run: Actions > Database backup > Run workflow, job `backup`, `first_run` ticked. Then run job `drill` once.
