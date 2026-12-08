# Fairview City Library · Obituary API

Express API for the Library's existing MySQL `obits` table, plus optional funeral-home XML feeds. Records in the table are **not** changed or migrated.

## Start

Use Node.js **20+** and MySQL with the existing `obits` table.

```bash
cp .env.example .env
# Set database credentials and optional feed URLs in .env
npm ci
npm run dev
```

- Health check: `http://localhost:3001/health`
- Search: `http://localhost:3001/obituary/search?q=smith`
- Individual record: `http://localhost:3001/obituary/archive-123` (also supports `notice-…` IDs while the notice remains in the feed)
- Browse: `http://localhost:3001/obituary/search?limit=12&offset=0`
- Filters: `q`, `name`, `first_name`, `last_name`, `born`, `death`, `description`, `location`
- Source: `source=all|archive|notices` (default `all`)
- Pagination: `limit` (max 48), `offset` (zero-based). Old `page` is accepted as an offset.

`total` counts matching records, and `results` is a paginated list with consistent `birth`, `death`, `maiden_name`, `source` and `id` fields. On a missing feed, the API continues with archive records and supplies a `warnings` array. If MySQL is unavailable, it returns `503` when there are no matching notices.

The browser accesses this service directly for search and individual records. The Next.js proxy is removed. Configure `FRONTEND_ORIGIN=https://obits.fairviewoklibrary.org` in production (or `http://localhost:3000` for local development). The default production allowlist is the library website origin; development also allows localhost. An explicit comma-separated `FRONTEND_ORIGIN` overrides the defaults. CORS is not authentication; the obituary API remains public.

## Search result ordering

The two funeral-home XML feeds are merged, deduplicated and sorted by death date
(newest first) **before pagination**. The library archive follows all matching
funeral-home notices and retains its existing `id DESC` order. The same sorting
applies to the funeral-home-only filter; archive-only searches are unchanged.

Death dates are parsed as calendar dates (ISO, US numeric and English month-name
formats). Year-only and month/year values sort using the first day of the known
period, without changing displayed dates. Missing or unrecognized dates appear
after dated funeral-home notices, but before archive records. Equal dates use a
stable record ID tie-breaker. The original source values and database are unchanged.

The ordering tests have no external dependencies:

```bash
node --test test/noticeOrder.test.js
```

Redeploy/restart the backend to clear its in-memory search cache. The existing
API contract and frontend pagination parameters are unchanged.

## Checks

```bash
npm test
```

The service caches feed downloads for 10 minutes and search responses for 90 seconds. No personal info is logged from search terms. Do not store secrets in the ZIP or commit `.env` to source control.

## Obituary body cleanup (HTML entities and formatting)

The `text` field is converted to **plain text before every API response**. This also
applies to existing MySQL archive rows and live funeral-home notices. The cleanup:

- Decodes nested HTML entities like `&amp;lt;p&amp;gt;`, `&amp;mdash;` and `&amp;rsquo;`.
- Removes HTML tags, rich-text editor attributes (`style`, `data-pasted`, etc.),
  CSS, scripts, comments and embedded SVG.
- Preserves obituary paragraphs as `\n\n` and line breaks as `\n` in JSON.
- Leaves the original MySQL `text` column **unchanged**. No migration required.

Restart the backend after updating it to clear any cached search responses.
Use the API's `text` property as ordinary text on the frontend; **do not** render
it as HTML or use `dangerouslySetInnerHTML`. For example, React/Next.js can use:

```jsx
<p style={{ whiteSpace: 'pre-wrap' }}>{obituary.text}</p>
```

The database must store the complete original obituary. The cleaner cannot
recover any text already cut off by a database column size limit or by ingestion.

Run the self-contained cleanup tests (no npm dependencies required) with:

```bash
node --test test/plainText.test.js
```

After `npm ci`, run the entire project suite with `npm test`.

## Coolify: secure MySQL connections (TLS)

This backend supports the same TLS settings as RaceScorer, but its database
hostname variable is **`DATABASE_ADDRESS`**, not `DB_HOST`.

1. Back up the existing MySQL database. Stop the Obits MySQL resource in
   Coolify, enable SSL under General, select **Verify Full**, save and start it.
2. In the **Obits backend** application (not the frontend or database), add a
   read-only Host File Mount in Persistent Storage:
   - Host source: `/data/coolify/ssl/coolify-ca.crt`
   - Container destination: `/etc/ssl/certs/coolify-ca.crt`
3. Set these runtime-only environment variables in the backend. Replace the
   placeholder with the DNS hostname in the Obits database's internal URL and
   TLS certificate. Do not copy a hostname from a different database.

   ```env
   DATABASE_ADDRESS=YOUR_OBITS_MYSQL_INTERNAL_HOSTNAME
   DB_SSL=true
   DB_SSL_CA=/etc/ssl/certs/coolify-ca.crt
   DB_ALLOW_PUBLIC_KEY_RETRIEVAL=false
   ```

   Keep the existing `DATABASE_USER`, `DATABASE_PASSWORD`, `DATABASE_NAME`,
   and `DATABASE_PORT` (normally 3306 on the internal Docker network). Make sure
   the backend and database share a network. Keep DB credentials runtime-only.
4. Redeploy the backend. In its running container terminal, check:

   ```bash
   ls -l /etc/ssl/certs/coolify-ca.crt
   npm run db:check
   ```

   The check authenticates and prints the TLS cipher negotiated by MySQL. It
   does not modify data. A hostname mismatch means `DATABASE_ADDRESS` does not
   match the certificate; do not disable verification to bypass it. `/health`
   is a process health check, not a database connectivity check.
5. During a maintenance window, restart MySQL, wait until it is healthy, then
   start/restart the backend and run `npm run db:check` before manually logging
   in as the application database user. Check an archive-only search, too.

When enabled, TLS validates both the CA and the database hostname. Missing or
invalid certificates fail closed; there is no automatic insecure fallback.
The certificate is read when the Express server starts, not during installation
or Docker image creation. No database schema changes or migrations are needed.

### Temporary compatibility mode (not recommended)

The old unconditional `allowPublicKeyRetrieval: true` has been removed. If TLS
is not available and you explicitly accept the risk of server impersonation
and password interception on an isolated trusted network, set:

```env
DB_SSL=false
DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true
```

The default for both flags is false; configure verified TLS for production.
See [Coolify database SSL](https://coolify.io/docs/databases/ssl) for certificate
mounting details. The existing public obituary API is not password-gated.


## Direct browser deployment check

Keep the existing MySQL TLS configuration unchanged. Set the backend runtime variable `FRONTEND_ORIGIN=https://obits.fairviewoklibrary.org`, then redeploy. The frontend build variable `NEXT_PUBLIC_OBITUARY_API_URL=https://api-obits.fairviewoklibrary.org` must point to the public HTTPS origin. Verify the API's CORS response header:

```bash
curl -i -H 'Origin: https://obits.fairviewoklibrary.org' 'https://api-obits.fairviewoklibrary.org/obituary/search?limit=1&source=archive'
```

Expect `Access-Control-Allow-Origin: https://obits.fairviewoklibrary.org` and a successful JSON response. Keep reverse-proxy rate limiting configured appropriately: set `TRUST_PROXY=true` only if there is exactly one trusted reverse proxy hop and direct backend access is blocked, so the rate limiter can distinguish visitor IPs. If the deployment has a different proxy topology, configure trust proxy accordingly. Database TLS and feed processing are unchanged.
