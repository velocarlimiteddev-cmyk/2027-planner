# 2027 Planner — vanilla PHP API

PHP 8.2+ (64-bit), with the cURL extension and trusted CA certificates. No Composer, framework, SQL database, or password login. Google OAuth is the **only** identity provider.

## Deployment (including shared hosting / subdirectory)

1. Place the **contents** of `backend/public/` at your desired API subdirectory. All requests use explicit PHP filenames; no URL rewrite or root-domain dependency. Apache can use the included `.htaccess` to forward the Authorization header and block direct helper access. On Nginx, ensure PHP receives the Authorization header.
2. Set the variables below via the server environment or copy `config.example.php` to **outside the entire document root**, named `planner-config.php` one directory above the document root. Alternatively set `PLANNER_CONFIG_FILE` to its absolute private path. Never upload private configuration into the public API directory.
3. Create a **private** writable database directory outside the site's entire document root (permissions 0700, owned by PHP). Keep the server secret stable. Rotating it changes record lookups.
4. In Google Cloud Console, configure the OAuth consent screen and create a **Web application** OAuth client. Register the exact public callback URI (API base + `/callback.php`) under Authorized redirect URIs. Authorization uses a full-page Google redirect, not the GIS popup.
5. Set `PLANNER_API_URL` on the Next.js server to your API base directory, and `PLANNER_WEB_ORIGIN` to the web app's origin. Do not prefix either with `NEXT_PUBLIC_`. Redeploy/restart the web app.

| Setting | Purpose |
|---|---|
| `PLANNER_SERVER_SECRET` | Stable 32+ character random secret (e.g. `openssl rand -hex 32`) |
| `PLANNER_STORAGE` | Absolute private database directory outside the webroot |
| `PLANNER_WEB_URL` | Exact frontend return URL, without query/fragment |
| `PLANNER_ORIGINS` | Comma-separated allowed browser origins (optional for the Next proxy) |
| `GOOGLE_CLIENT_ID` | Google Web OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google Web OAuth client secret (PHP only) |
| `GOOGLE_REDIRECT_URI` | Exact API callback URL registered in Google Cloud |
| `GROQ_API_KEY` | Groq key for AI planning, from console.groq.com/keys (PHP only) |
| `AI_DAILY_LIMIT` | Planning messages per account per day, default 40 |
| `GROQ_MODEL` | Optional. Default `openai/gpt-oss-120b`; `openai/gpt-oss-20b` steps in when it is busy |

## Updating on cPanel

1. Pull the latest code. If your API folder is a copy of `backend/public/`, copy it again: `push.php`, `ai.php` and `cron.php` are new.
2. Add `GROQ_API_KEY` to your private `planner-config.php`. Never commit it.
3. In cPanel → Cron Jobs, add a job that runs every minute (`* * * * *`), using your own path and the same PHP version as the site (8.2 or newer):

   ```sh
   /opt/cpanel/ea-php82/root/usr/bin/php /home/USER/public_html/API_FOLDER/cron.php
   ```

   It prints nothing when all is well. Cron reads `planner-config.php`, not variables set in `.htaccess`, so keep every setting in that file.
4. In the planner, open Settings → Calendar → Notifications and press Test. Within a minute or two it should say "On, even when the planner is closed."

Notification keys are created automatically in the private database. Keep that folder: without it, devices have to subscribe again.

## Tests

```sh
php backend/tests/encryption.php
node --test backend/tests/
```

### Local development

```sh
export PLANNER_SERVER_SECRET="$(openssl rand -hex 32)"
export PLANNER_STORAGE="$HOME/.planner-2027-db"
export PLANNER_WEB_URL="http://localhost:3000/"
export PLANNER_ORIGINS="http://localhost:3000"
export GOOGLE_REDIRECT_URI="http://localhost:8000/callback.php"
# Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET privately.
php -S localhost:8000 -t backend/public
```

Use a persistent server secret rather than generating a new one at every restart. Configure the matching local Google redirect URI. Copy web/.env.example to web/.env.local for local Next.js.

## File database

Records live in private JSON collections with HMAC-derived filenames and atomic replacement writes:

- `users/` — accounts keyed by stable Google subject, not mutable email.
- `planners/` — one version-1 planner snapshot per account (2 MB limit).
- `sessions/` — opaque 30-day session records; raw tokens never stored.
- `devices/` — browsers that get notifications, with their upcoming reminder titles and times.
- `profiles/`, `usernames/` — public pages: what each owner chose to show, and who holds a username.
- `ai_usage/`, `system/` — daily planning counts, notification keys and the last cron run.
- `oauth_states/`, `oauth_codes/` — short-lived, one-use OAuth transactions (claimed atomically before consumption).

The database is plain JSON, **not encrypted at rest**. Back up user and planner collections securely. Use HTTPS in production and host-level rate limits and filesystem/storage quotas. PHP opportunistically removes expired records; for large deployments, arrange a scheduled cleanup of expired session/transaction files (do not remove user or planner records). The file database is intended for a single PHP host with a persistent local filesystem; use a shared database if horizontally scaling to multiple hosts.

## API

All endpoints use `index.php?action=...` except the Google callback:

| Method | Action | Auth |
|---|---|---|
| POST | start | Browser SHA-256 challenge; returns Google authorization URL |
| GET | callback.php | OAuth state, code exchange with Google, PKCE |
| POST | exchange | One-time code and matching browser verifier |
| GET | me | Session bearer |
| POST | logout | Session bearer (revokes session) |
| GET | planner | Session bearer |
| PUT | planner | Session bearer + validated planner JSON |
| GET, PUT | push | Session bearer; notification key, or this device's reminders |
| POST | push-test, push-remove | Session bearer; own devices only |
| POST | plan | Session bearer; planning chat through Groq |
| GET, PUT | page | Session bearer; the public page's settings and its copy of what is shown |
| POST | page-remove | Session bearer; turns the public page off |
| GET | public&username=… | None; what the owner chose to show |

The server exchanges Google's authorization code and retrieves the account directly from Google's UserInfo endpoint. Google tokens never reach the browser or get stored. A fragment carries only a short-lived, browser-bound exchange code to the web app, which redeems it through Next.js. The proxy keeps the resulting session in an HttpOnly SameSite=Lax cookie. The backend never trusts an email or user ID provided by the client.

Cloud upload/restore remain explicit to prevent unexpected replacement of offline data. Existing local/importable backups still work. Legacy manual sync keys are no longer accepted; if you used any prior server backups, export those from the existing app first, then upload after signing into Google. Native Flutter clients aren't changed yet.
