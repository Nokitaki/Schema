<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->


## Security & File Privacy Constraints

- **Environment Files**: NEVER read, view, grep, or output the contents of `.env` or any `.env.*` files (e.g., `.env.local`, `.env.production`).
- **Security Directory**: DO NOT inspect, read, or search inside the `security/` directory.
- **Secrets & Credentials**: If configuration or secrets are needed, ask the user to provide mock values or environment variable names only; never attempt to inspect active secret values.


### Strictly no Playwright, Let user manually check

### UI & Layout Constraints
- **Toolbar Right Item Limit**: The right-side toolbar is strictly limited to 4 items per page (`TOOLBAR_PAGE_SIZE = 4` in `src/components/workspace.tsx`). Do NOT increase this value, as it causes toolbar overflow and wrapping issues.