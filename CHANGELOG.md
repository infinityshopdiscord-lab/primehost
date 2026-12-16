# Changelog

## Prime Hosting Winter Control Suite

- Replaced the previous RDP node/agent and SQLite architecture with a Render Web Services control plane.
- Migrated Prisma datasource to PostgreSQL for external persistent database support.
- Added Render API integration for service creation, listing/sync, deploys, restart, suspend, resume and admin-only deletion.
- Added customer registration/login and administrator-only account management.
- Added service ownership and administrator-granted full access for shared services.
- Added audit events, Render health endpoint, deployment history and a Render Blueprint for the API and two static panels.
- Rebuilt both React panels with a winter palette: navy, ice blue, crimson and gold gradients with subtle snowfall.
