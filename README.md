# Overdrive Accounting Services

React/Vite website served by a Cloudflare Worker, with D1 for appointments and messages, R2 for client documents, and a credential-protected admin workspace at `/admin`.

## Project structure

```
src/
  main.jsx            Route selection
  pages/              One file per page
  components/         Shared pieces; admin/ and portal/ hold workspace components
  data/               Site content (services, team, FAQ, insights, blog snapshot)
  config/             Site-wide constants
  lib/                API and blog helpers
  styles/             Stylesheets
worker/
  index.js            Entry point: HTTP and inbound email
  config.js           Shared constants
  routes/             Public, admin and client API routes
  services/           Authentication, records, documents and mail
  lib/                HTTP, validation, sessions, crypto, files and Turnstile
cloudflare/           D1 schema and migrations
public/               Static files and images
tests/                Security and asset tests
docs/                 Deployment guide
```

## Local development

```bash
pnpm install
pnpm dev          # front end only
```

For the full site with the API, copy `.dev.vars.example` to `.dev.vars`, fill it in, then:

```bash
pnpm db:local     # create the local database tables
pnpm dev:worker   # build and run the Worker locally
```

`.dev.vars` is ignored by Git.

## Checks

```bash
pnpm check        # lint, formatting, build and tests
pnpm format       # apply formatting
```

The tests run the Worker locally with a temporary database. They never contact your Cloudflare account and never send email.

## Deployment

Follow [docs/deployment.md](docs/deployment.md).

## Security controls

- Admin sessions are random tokens stored hashed in D1, expire after 8 hours, and are revoked on sign-out or when the admin password or session secret changes.
- Rate limits are enforced by the Worker (`ratelimits` in `wrangler.jsonc`): 5 sign-ins, 5 form submissions, and 120 API requests per minute per IP.
- Turnstile and rate limiting fail closed in production when their configuration is missing.
- State-changing requests must come from the same origin.
- All input is validated and length limited. Internal error details are only written to the logs.
- Uploads are limited to approved document types and 25 MB. The server checks file signatures and decides the content type.
- Every response carries a Content Security Policy and related security headers. Images are served from this site only.
- The built-in client portal API (`/api/client/*`) is disabled: the public Client portal link points to SecureFilePro. Do not set `CLIENT_PORTAL_ENABLED=true` without first adding email verification. Self-registration stays blocked either way.

Known limits:

- Inbound email senders are not verified: confirm unexpected requests through another channel.
- Uploaded files are not scanned for malware. Open Office and CSV files with macros and external content disabled.
- The admin workspace uses a single password. Protect `/admin*` and `/api/admin/*` with Cloudflare Access and multi-factor authentication.

## Email

Verify the domain in Resend and create a Cloudflare Email Routing rule for `Info@OverdriveAccountingServices.com` that sends to this Worker. Incoming messages are stored in D1 and appear under **Clients & inbox**. Outbound messages are sent through Resend.

## Blog content

Articles are stored in `src/data/blogContent.json` and their images in `public/images`. To refresh both from the original WordPress site, run `node scripts/sync-blog.mjs`. Once the main domain points to the Worker, set `BLOG_SOURCE` to wherever WordPress is still reachable.
