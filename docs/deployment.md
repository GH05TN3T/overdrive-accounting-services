# Deployment

The D1 database is named `overdrive` and is bound in `wrangler.jsonc`.

## Client documents (R2 pending)

R2 is not enabled yet, so its binding is commented out. Until it is restored, the site, appointments and messages work, but documents cannot be uploaded or downloaded.

1. Enable R2 in the Cloudflare dashboard.
2. Create the bucket: `pnpm exec wrangler r2 bucket create overdrive`. Keep public access disabled.
3. Uncomment `r2_buckets` in `wrangler.jsonc`, then commit and deploy.

## First deployment

1. Check the project locally:

   ```bash
   pnpm install --frozen-lockfile
   pnpm check
   ```

2. Create the sessions table. Without it nobody can sign in.

   ```bash
   pnpm db:migrate:remote
   ```

   For a brand new, empty database run `cloudflare/schema.sql` instead:

   ```bash
   pnpm exec wrangler d1 execute overdrive --remote --file=cloudflare/schema.sql
   ```

3. Set the secrets. Never commit these values. Admin sign-in stays blocked if the first two are too short.

   ```bash
   pnpm exec wrangler secret put ADMIN_PASSWORD        # 12+ characters, unique to this site
   pnpm exec wrangler secret put ADMIN_SESSION_SECRET  # 32+ random characters
   pnpm exec wrangler secret put TURNSTILE_SECRET_KEY
   pnpm exec wrangler secret put RESEND_API_KEY
   ```

4. Check the project again and deploy:

   ```bash
   pnpm run deploy
   ```

## Cloudflare Git builds

- Build command: `pnpm build`
- Deploy command: `npx wrangler deploy`
- Production branch: `main`
- Build variable: `VITE_TURNSTILE_SITE_KEY`

## Dashboard settings

- Protect `/admin*` and `/api/admin/*` with a Cloudflare Access application that requires multi-factor authentication.
- Keep public access to the R2 bucket `overdrive` disabled.
- Add every hostname that serves the site to the Turnstile widget and to `TURNSTILE_HOSTNAMES` in `wrangler.jsonc`.
- Enable two-factor authentication on the Cloudflare and GitHub accounts.

## Production domain

`robots.txt`, `sitemap.xml` and `llm.txt` already use `https://overdriveaccountingservices.com`.

1. Back up the current WordPress site: the next step replaces it on that hostname.
2. Add `overdriveaccountingservices.com` as a custom domain for the Worker.
3. Confirm the DNS record is proxied through Cloudflare and that the existing mail (MX) records are preserved unless Email Routing is replacing them on purpose.
4. Verify the Resend sending domain.
5. Purge the Cloudflare cache.
6. Test `/`, `/about`, `/insights`, `/faq`, `/admin`, the appointment form, document upload and download, and the SecureFilePro client portal link.
