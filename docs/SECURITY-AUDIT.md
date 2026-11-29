# Security and code audit — METEORS ENERGY CRM

Audit date: 2026-11-29
Reviewed branch: `main`
Audit branch: `ai/audit-security-ci`

## Scope and limits

Reviewed the tracked application structure, `src/index.ts`, `public/index.html`, `worker.js`, SQL migrations, package scripts, Wrangler configuration, existing GitHub Actions workflow, and deployment documentation. This is a source-level review only: no production requests, live Cloudflare secrets, D1 data, or runtime penetration tests were performed. Findings below should be validated in a staging environment.

## Findings

### High — Legacy root `worker.js` is a second, outdated application entry point
The root file contains a separate API implementation with materially different authentication and authorization behavior from the documented production entry point. For example, its first-admin registration flow and session/token handling differ from `src/index.ts`; its customer/list handling is also not equivalent. The deployment documentation says to deploy `src/index.ts` and not the legacy bundle, but the legacy file remains tracked.

**Risk:** accidental deployment or reuse of the legacy worker can reintroduce weaker controls and inconsistent behavior.

**Recommendation:** remove the legacy worker after confirming no deployment uses it, or move it under an explicitly archived location and add a CI guard that production Wrangler config must continue to use `src/index.ts`.

### High — Authorization is role-based but not consistently record/assignment-based
The API checks role membership for resources, but lead and other record operations do not consistently enforce ownership/assignment restrictions (for example, salesperson access to leads is not scoped to `assigned_to`). `PUT` also reports success based on the update query without checking whether the requested record existed.

**Risk:** users with a permitted role may view or modify records outside their intended sales/team scope; nonexistent IDs can appear to update successfully.

**Recommendation:** define the intended row-level access policy, enforce it in each list/read/update/delete query, and return 404 when an update affects no row. Add automated role/record-isolation tests before production use.

### Medium — No automated test suite for authentication, RBAC, and customer isolation
The current `npm run check` runs TypeScript and a UI script, but there are no API integration tests covering first-admin race behavior, login/session expiry, role denial, customer A/B isolation, upload/download authorization, or invalid input.

**Risk:** security regressions can pass current checks.

**Recommendation:** add Worker/D1 tests for auth and role boundaries, including negative tests.

### Medium — CI uses `npm install` without a committed lockfile
The repository has no `package-lock.json`, and the existing workflow runs `npm install`.

**Risk:** dependency resolution can change between runs, reducing reproducibility and increasing supply-chain uncertainty.

**Recommendation:** generate and commit a lockfile from a trusted environment, then use `npm ci`.

### Medium — CI deployment is tied to pushes to `main`
The existing workflow deploys to Cloudflare on a successful push to `main`. This is convenient, but there is no source-level evidence of required reviewer approval or branch protection.

**Risk:** an unreviewed change merged/pushed to main can deploy automatically.

**Recommendation:** require PR review and passing checks in GitHub branch protection/rulesets; use a protected Cloudflare environment with required reviewers for production deployment.

### Medium — Upload type validation relies on declared MIME type
The document endpoint checks the browser-provided MIME type and file size, but does not inspect file signatures.

**Risk:** a file with a misleading MIME type can be stored as an allowed document. Files are served as attachments with `nosniff`, which reduces browser execution risk but does not replace content validation.

**Recommendation:** verify file signatures, use a private object store with access controls, and consider malware scanning before enabling production uploads.

### Low — Security headers are incomplete
The frontend sets some headers on file/legacy responses, but the current Worker does not centrally set a complete production security-header policy (for example, CSP and HSTS).

**Risk:** defense-in-depth is weaker, especially for a frontend containing inline scripts.

**Recommendation:** add headers after establishing a CSP compatible with the inline app (prefer moving scripts/styles to files or using hashes/nonces), and configure HSTS only for the verified production domain.

### Low — No rate limiting / account lockout / MFA
Deployment documentation already lists rate limiting, account lockout, password reset, MFA, and session management as pre-launch gaps.

**Risk:** login and first-admin endpoints are exposed to automated abuse; account recovery and stronger authentication are not available.

**Recommendation:** add edge rate limits/Turnstile, MFA for administrators, and a session management/revocation UI before production use.

## Existing positive controls observed

- Current `src/index.ts` uses PBKDF2-SHA256 with per-user salts and a high iteration count.
- Session tokens are stored as HMAC-SHA256 hashes using `SESSION_SECRET`.
- Session cookies are HttpOnly, SameSite=Lax, and Secure on HTTPS.
- Protected APIs use role checks; customer portal queries are scoped to the authenticated customer ID.
- Document downloads check customer ownership and use private/no-store plus nosniff headers.
- Production deployment docs explicitly say not to deploy `worker.js`.

## Checks added in this branch

A separate GitHub Actions workflow runs on branch pushes and pull requests, with read-only repository permissions. It installs dependencies, runs the existing TypeScript/UI checks, and runs npm's high-severity dependency audit. This workflow does not deploy.

## Remediations implemented in this PR branch

- Salesperson lead and follow-up lists are scoped to records assigned to the signed-in user; new leads/follow-ups are assigned to that user.
- Salesperson customer and quotation lists are scoped through assigned leads. Sales users cannot reassign leads, attach arbitrary customers, or create quotations for unassigned leads; updates are similarly scoped.
- Updates and deletes now return 404 when no record is affected.
- Uploads validate basic file signatures against the declared MIME type (PDF, JPEG, PNG, WEBP, plain text, XLSX/DOCX ZIP signatures). This is a basic type check, not malware scanning or full structural validation.
- Wrangler is pinned to 4.169.1 and Workers types to 5.20261129.1 to resolve the dependency audit findings observed during CI.
- The latest GitHub Actions checks passed: TypeScript/UI/source regression checks and `npm audit --audit-level=high`. The existing CRM CI check also passed; its Cloudflare deploy job was skipped for the pull request.

## Not performed

No live deployment, secrets, production database, third-party account, or customer records were accessed. No changes were made to production DNS or Cloudflare resources. This report is not a substitute for a runtime security test or independent penetration test.
