# Publishing apps to uimemocho.github.io

See [PUBLISHING.md](PUBLISHING.md) for the shared release commands used by all agents.

## Standing user preference

When the user asks to publish or register a new game/tool on this site, complete
the entire workflow without repeating deployment confirmation questions:
implementation, catalog registration, thumbnail, commit/push, deployment and live
verification. Use existing authorized connections. If authentication has expired
or a genuinely new permission is required, explain the specific blocker. Never
claim completion while authentication or production deployment is pending.
This preference does not authorize posting to X or sending other messages.

### Test publication before updating production (standing user request)

Before an update to an app that is already live replaces production, first
publish a debug test build and let the user check it in a browser:

- Put it at a separate unlisted path such as `public/apps/<slug>-<suffix>/`.
  Do not add it to `data/projects.json` and do not touch `public/apps/<slug>/`.
- Enable the app's debug features even on the public host (and any
  browser-playable fallback, e.g. gauge mode instead of motion sensors).
- Add `<meta name="robots" content="noindex,nofollow">`.
- Use a separate `localStorage` namespace (e.g. prefix keys with `<slug>dev:`)
  so testing or debug resets cannot change production save data on the same
  origin.
- Report the test URL. Overwrite production (debug hidden, production storage
  keys, catalog `updatedAt`) only after the user explicitly says to publish to
  production.
- After production is live and verified, the test build is no longer needed.
  Propose removing `public/apps/<slug>-<suffix>/`, so old test builds do not
  accumulate. Keep `finger-power-store`: it is the in-store build, not a test.

## Start from the latest GitHub state

GitHub `main` is the source of truth. Local working folders (including the Mac
production folders) may be older: the 2026-12-29 cleanup was committed directly to
`main` and was not synced to them.

- Before starting work, fetch the latest `main` and compare it with the local copy.
- Never overwrite the repository with an older local folder or build. Check the
  diff before each push: it must contain only the intended changes.
- Do not bring back the works and test builds removed on 2026-12-29 (`potechi-shock`,
  21 test/preview folders) unless the user asks for it.
- Do not undo the 2026-12-29 size reductions. When updating `hokusai`,
  `ginbukuro-maker` or `hokusai-karuta`, start from the version on `main`, which
  uses external lossless WebP / MP3 files, not from an older PNG/Base64 version.

## Production layout

- Repository: `uimemocho/uimemocho.github.io`, branch `main`.
- Public site: `https://uimemocho.github.io/`.
- Put static apps in `public/apps/<slug>/`; the live URL is `/apps/<slug>/`.
- Register apps in `data/projects.json`, following the current entry schema and
  preserving existing entries. Use a unique stable slug.
- Catalog thumbnails must be exactly 640x336 WebP (downscale the 1200x630 OGP
  image). Other sizes leave side gaps in the list and fail `npm run check:publish`.
  Do not bake side bars or margins into the artwork.
- Store catalog thumbnails in `public/project-thumbnails/catalog/`, following
  current entry conventions for the referenced URL.
- `.github/workflows/pages.yml` assembles the root site and `public/` into `_site`
  and deploys Pages on main pushes. A root `apps/` directory is not the source path.

## File size and assets (standing user request)

Keep apps light, but never at the expense of art quality, sound quality, effects
or controls.

- Prefer WebP for images, lossless where needed. Keep the resolution, colors and
  alpha channel of transparent images.
- Avoid embedding large images or audio as Base64. Consider external files in the
  app folder, referenced by relative paths. Small apps stay single-file HTML.
- Do not publish unused assets, duplicates or development files.
- Consider load time and runtime cost on iPhone 11 Safari.
- When publishing, check and report the size of the app and of the whole site:
  `du -sh public/apps/<slug> public`. GitHub Pages allows 1 GB; the site was
  191.0 MB on 2026-12-29.

Size targets per app (guidelines, not hard limits; if an app exceeds its target,
report the size and the main cause):

| Type | Target |
| --- | --- |
| Simple tool | 500 KB or less |
| Mini game | 1 MB or less |
| Game with images/audio | 3 MB or less |
| Rich 3D / horror game | 5 MB or less |
| Large work | 10 MB or less |

## End-to-end publication

1. Fetch the latest `main`, then inspect current repository instructions, catalog
   schema and workflows.
2. Prepare the complete app, catalog entry and thumbnail. Check asset paths under
   `/apps/<slug>/`, mobile portrait layout, iPhone Safari-compatible interactions
   and the size targets above.
3. Run checks relevant to the change, then commit/push using an available GitHub
   integration or authenticated git. GitHub browser editing is also authorized as
   fallback if integration writes are unavailable. Do not repeatedly retry an
   integration after an established authorization error.
4. Verify the Pages workflow for the actual commit and its production deployment.
5. Open the live app and catalog. Check loading, thumbnail, launch link and key
   controls. Confirm the game or tool entry includes a single data-uimemocho-play marker
   and that the catalog can load the counters. Do not generate artificial votes or plays.
6. Report the live URL, app and site size, and actual verification outcome. A source commit alone is
   not publication completion.

## Play counts and the existing deployment connection

- Production uses the existing Cloudflare Worker `uimemocho-likes` and its existing
  D1 database. Config: `likes-worker/wrangler.jsonc`; frontend: `data/likes.json`.
- The Worker recognizes newly published catalog slugs automatically, cached for
  up to 60 seconds. Keep the existing Worker name and frontend endpoint. Adding a catalog entry does not require redeploying the Worker.
- Worker source changes are tested/deployed by `.github/workflows/likes.yml` using
  the existing Actions repository secret `CLOUDFLARE_API_TOKEN`. This connection
  successfully deployed to production on 2026-11-03.
- Do not ask for token creation/registration again unless actual deployment
  evidence shows that the existing connection is missing, expired or insufficient.
- If an earlier workflow skipped deployment for missing credentials, rerun the
  latest applicable workflow after connection. A successful job with a skipped
  deploy step is not proof of a production update.
- Local checks: `npm run check:publish` and `npm run preview` (Node 22.13+). After deployment use `npm run verify:live -- <slug>`.
- Do not add tracking tags to app sources. Pages injects GA4 with the existing
  GA_MEASUREMENT_ID variable and the first-input counter into listed games and tools.
  Keep a closing </head> in each game and tool entry. See README.md for details.
- Never retrieve, print or commit secret values; use the Actions secret in place.
- Preserve existing votes and the D1 binding. Do not replace shared counts with
  local-only counts or use another app's slug for a new app.

## Product preferences

- Mobile portrait, lightweight, intuitive UI and minimal explanatory text.
- No emoji icons; use the established icon system or SVG.
- Preserve app-specific requirements and existing behavior during publication.
- Do not add paid services or upgrade plans during routine publication.

## New games and ads

Every new catalog game must include the result and retry callbacks in its
entry HTML. Implement them as part of the normal release, without asking the
user for tags, credentials or per-game ad settings. Follow [PUBLISHING.md](PUBLISHING.md#h5-games)
for pause, mute, restore, standalone fallback, leave and local mock testing.
Never infer breaks from clicks or add ad SDKs to source files. Do not add new
slugs to scripts/pre-h5-games.json. Tools are excluded. Leave live ad settings
unchanged during releases. Run npm run check:publish before committing.
