# Fairview City Library — Persistent Obituary API

The obituary website now reads **MySQL records**, not transient XML feed responses. The original `obits` table is retained unchanged. The new `obituary_records` table stores complete long-form text, funeral-home details, source URLs, staff edits and timestamps. On first start, the backend creates the new table and copies existing `obits` records **with their numeric IDs** so `archive-123` bookmarks keep working. A completed migration flag prevents deleted records from reappearing on restart.

## Deployment sequence

1. **Back up your obituary MySQL database.** Keep its Coolify storage/database resource.
2. Deploy this Obits backend first. Preserve the existing `DATABASE_*`, `DB_SSL`, `DB_SSL_CA`, and funeral-home feed environment variables. The MySQL user needs `CREATE` permission the first time the new tables are initialized.
3. Add a unique secret (generate with `openssl rand -hex 32`) to the **Obits backend** as `OBITUARY_ADMIN_KEY`. Never use a public `NEXT_PUBLIC_` secret.
4. Keep both `PIERCE_FUNERAL_HOME` and `FAIRVIEW_FUNERAL_HOME` set to your existing XML endpoints. Set `OBITUARY_AUTO_SYNC_MINUTES=60` (or `0` to disable periodic syncing).
5. Verify `/health` and `/obituary/search?limit=1` on your existing Obits API origin. The latter should show persisted records even when the feeds are unavailable.
6. In the **main library backend**, set `OBITUARY_API_URL` to this Obits backend's *internal* address, or its existing public HTTPS API URL. Set `OBITUARY_ADMIN_KEY` to the **same** strong secret. Do **not** use the main library's `LIBRARY_API_KEY` as the Obits management secret.
7. Deploy the main library backend and frontend. In **Admin → Obituaries**, choose **Import Excel** and select the uploaded `Published Obituaries Export - Fairview Funeral Home and Pierce Funeral Home (OK).xlsx` workbook. It contains **1,986 rows** (1,109 from Fairview Funeral Home and 877 from Pierce Funeral Home).
8. Click **Update from funeral homes** to save the feeds' current records into MySQL. Future periodic refreshes save newly visible records without deleting those no longer shown in the latest-50 feeds.
9. Deploy the supplied Obits frontend (small updated source-label text; existing public routes remain unchanged).

**The workbook is not silently imported during deployment:** an administrator must use the Import Excel button. The feed API cannot retrieve historical records it does not expose; use the workbook to backfill those older obituaries. The one-time legacy MySQL migration occurs automatically at startup.

## What the system does

- Public `/obituary/search?source=all|archive|notices&limit=12&offset=0&q=...` searches saved MySQL records only. `notices` filters saved funeral-home records; `archive` filters legacy and manually entered records.
- Public `/obituary/archive-123` returns stable numeric IDs; saved notices also resolve via their older `notice-<hash>` identifier after a successful feed sync.
- Staff add, edit, hide and restore records from the **main library CMS**, with custom permission `obituaries.manage` (granted to Super Admin and Admin by default).
- **Update from funeral homes** imports the records currently exposed by the existing XML endpoints. Imports are idempotent by URL/record key/name and dates. They never delete old records or overwrite staff-edited text.
- **Excel import/export** supports the uploaded workbook's column names: `funeral_home`, `funeral_home_city`, `funeral_home_state`, `first_name`, `middle_name`, `last_name`, `birth_date`, `death_date`, `published_date`, `obituary_text`, `obituary_url`. Exports also contain `person`, `maiden_name`, `location`, `thumbnail`, `submitter`, `source_type`, `active`, `record_key` for round-tripping.
- Imported HTML is converted to safe plain text, keeping paragraphs. The new text column is `LONGTEXT`, not the old 1024-character `VARCHAR`.
- Excel calendar dates and Excel numeric dates are accepted. Workbook import is limited to 16 MB compressed/75 MB expanded; the supplied 1.8 MB workbook is supported.
- “Delete” hides a record from public search, preserving a recoverable record. Staff may restore it by editing and checking **Visible in public search**. A later feed sync will not republish a hidden record.
- The first legacy migration and all imported data are held in MySQL. Backup the **new** tables (`obituary_records`, `obituary_store_state`) along with `obits` going forward.

## API security and automation

`/admin/obituaries/*` routes require `x-obituary-admin-key` matching `OBITUARY_ADMIN_KEY` (32+ characters). Do not make these calls directly from browser JavaScript; the main library backend enforces logged-in staff permissions then forwards them over a server-to-server connection. If your Obits API is publicly reachable, protect access to the management URL at the reverse proxy as an additional defense where possible.

The optional automatic synchronizer runs at startup and at `OBITUARY_AUTO_SYNC_MINUTES` intervals while feed URLs are configured. If a feed fails, previously saved obituaries remain available. Restarting the service does not clear the database.

## Tests and limitations

Run `npm ci && npm test`. The self-contained XLSX and import-domain checks run without installing npm dependencies:

```bash
node --test test/xlsx.test.js test/record-import.test.js
```

A full MySQL migration, Excel import against your live data, and real XML-feed sync must be verified after deployment. **Back up the database first.**

### Existing MySQL TLS configuration

The backend continues to use `DATABASE_ADDRESS`, `DATABASE_USER`, `DATABASE_PASSWORD`, `DATABASE_NAME`, `DATABASE_PORT`, `DB_SSL`, and `DB_SSL_CA`. In Coolify, use a mounted CA path such as `/etc/ssl/certs/coolify-ca.crt` with `DB_SSL=true`; see `.env.example`. Do not disable certificate verification to fix a DNS or CA error.
