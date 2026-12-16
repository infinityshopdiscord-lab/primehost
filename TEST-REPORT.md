# Prime Hosting validation report

## Passed

- Backend JavaScript syntax checks (`npm run check`).
- Four mocked Render API adapter tests (`npm test`): service listing, service creation payload, restart mapping, and redeploy mapping.
- JSX/JavaScript syntax parsing for both React panels.
- `render.yaml` YAML parsing and three-service structure check.
- All three `package-lock.json` files match their corresponding `package.json` dependency manifests.

## Not run in this build environment

- Full Vite production bundles: the available extracted `node_modules` came from the Windows source archive and did not contain Rollup's Linux native optional package. The lockfiles do include the Linux package, so a clean `npm ci` on Render should install the correct binary.
- Prisma client generation/schema push: Prisma attempted to download its Linux engine, but outbound package/binary network access was unavailable in this environment. Render's Linux build runs `npm run db:generate` and the service startup runs `npm run db:push`.
- Live Render API/database integration: requires the owner's `RENDER_API_KEY`, `RENDER_OWNER_ID`, and external PostgreSQL `DATABASE_URL`; no credentials are embedded in this archive.

This report distinguishes source/unit validation from a live deployment test. Configure the required environment variables and complete the first Render deploy before using it with real customer services.
