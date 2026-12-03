# Overdrive Accounting Services

React/Vite website with Cloudflare Worker APIs, D1 appointments, R2 client documents, and a credential-protected admin workspace.

## Local development

```bash
pnpm install
pnpm dev
```

For local Worker/API development, copy `.dev.vars.example` to `.dev.vars` and run:

```bash
npx wrangler dev
```

`.dev.vars` is ignored by Git. Production deployments use Cloudflare Runtime secrets instead of a project `.env` file.

## Cloudflare setup

The D1 database and R2 bucket are both named `overdrive` and are already bound in `wrangler.jsonc`. Keep public access to the R2 bucket disabled.

1. Create the tables. For a new, empty database:

```bash
npx wrangler d1 execute overdrive --remote --file=cloudflare/schema.sql
```

For the existing database, apply only the sessions migration (required before anyone can sign in):

```bash
npx wrangler d1 execute overdrive --remote --file=cloudflare/migrations/0007_security_sessions.sql
```

2. Set `ADMIN_EMAILS` in `wrangler.jsonc` to the email addresses allowed into the admin workspace.
3. Set the secrets. Never commit these values:

```bash
npx wrangler secret put ADMIN_PASSWORD        # 12+ characters, unique to this site
npx wrangler secret put ADMIN_SESSION_SECRET  # 32+ random characters
npx wrangler secret put TURNSTILE_SECRET_KEY
npx wrangler secret put RESEND_API_KEY
```

4. Create a Cloudflare Turnstile widget for the site hostname and add its public site key as the build variable `VITE_TURNSTILE_SITE_KEY`.
5. Build and deploy:

```bash
pnpm install --frozen-lockfile
pnpm build
npx wrangler deploy
```

The built-in client portal API (`/api/client/*`) is disabled: the public Client portal link points to SecureFilePro. Do not set `CLIENT_PORTAL_ENABLED=true` without first adding email verification. Self-registration stays blocked either way.

Blog articles are stored in `src/data/blogContent.json` and rendered inside the demo. To refresh the local snapshot from the original published content, run `node scripts/sync-blog.mjs` before committing; the deployed site does not request the original site at runtime.

Verify the domain in Resend and create a Cloudflare Email Routing rule for `Info@OverdriveAccountingServices.com` that sends to this Worker. Incoming messages are stored in D1 and appear under **Clients & inbox**. Outbound messages are sent through Resend.

The public appointment form writes to D1. Client documents are stored in the private R2 bucket. Staff use `/admin` to review appointments, change status, and manage documents. The dashboard polls for updates every 30 seconds and also has a manual refresh action.

## Security controls

- Admin sessions are random tokens stored hashed in D1, expire after 8 hours, and are revoked on sign-out or when the admin password or session secret changes.
- Rate limits are enforced by the Worker (`ratelimits` in `wrangler.jsonc`): 5 sign-ins, 5 form submissions, and 120 API requests per minute per IP.
- Turnstile and rate limiting fail closed in production when their configuration is missing.
- State-changing requests must come from the same origin.
- All input is validated and length limited. Internal error details are only written to the logs.
- Uploads are limited to approved document types and 25 MB. The server checks file signatures and decides the content type.
- Every response carries a Content Security Policy and related security headers.
- Inbound email senders are not verified: confirm unexpected requests through another channel.
- Uploaded files are not scanned for malware. Open Office and CSV files with macros and external content disabled.
- Recommended extra layer: protect `/admin*` and `/api/admin/*` with Cloudflare Access and multi-factor authentication.

## Cloudflare Pages

- Build command: `pnpm build`
- Output directory: `dist`
- Production branch: `main`
- Deploy command: `npx wrangler deploy`
- Build variable: `VITE_TURNSTILE_SITE_KEY`
