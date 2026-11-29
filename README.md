# Satisium Assets CDN

Canonical Origin: `https://assets.satisium.com/<scope>/...`

Only `public/` is deployed to Cloudflare Pages. Root configuration, scripts, and documentation (`scopes.json`, `scripts/`, `README.md`, `RUNBOOK.md`) are never served publicly.

## Registered Scopes (`scopes.json`)

| Scope | License | Owner | Purpose |
| :--- | :--- | :--- | :--- |
| `brand` | All Rights Reserved | `@satisium/core` | Official Satisium logos, wordmarks, favicons, trademarked marks |
| `shared` | MIT | `@satisium/core` | Cross-product demo avatars, placeholders, textures, audio |
| `ui` | MIT | `@satisium/core` | `ui.satisium.com` previews and in-demo assets |
| `ease` | MIT | `@satisium/core` | `ease.satisium.com` OG cards, previews, docs media |
| `tweak` | MIT | `@satisium/core` | `tweak.satisium.com` OG cards, previews, docs media |

Standard per-product subfolders: `og/`, `previews/`, `demos/`, `docs/`.

## Rules & Limits

- **Hard Cap:** `15 MiB` per file (Cloudflare Pages hard cap is `25 MiB`).
- **Soft Warnings:** Images `> 500 KB`, Videos `> 5 MB`.
- **Naming:** Strict `kebab-case` paths; no spaces or uppercase letters.
- **Immutable Cache Law:** All scope paths are served with `Cache-Control: public, max-age=31536000, immutable`. Never overwrite a live media file in place — always bump a versioned filename (`my-clip-v2.mp4`).
- **Banned Formats & LFS:** No `.mov`, `.bmp`, `.psd`, `.tiff`, `.wav`, `.avi`, `.raw`, `.ai`, `.fig`, and no Git LFS.

## Onboarding a New Product Scope (3 Steps)

1. Register the scope in `scopes.json` under `scopes`.
2. Create `public/<scope>/.gitkeep` and add a `/<scope>/*` `immutable` rule in `public/_headers`.
3. Run `node scripts/validate-assets.mjs` and open a PR.

## Local Validation

```bash
node scripts/validate-assets.mjs
```

## Licensing

Repository scripts and media under `public/shared/`, `public/ui/`, `public/ease/`, and `public/tweak/` are MIT-licensed ([LICENSE](LICENSE)). Official brand marks under `public/brand/` are **All Rights Reserved** ([public/brand/LICENSE.md](public/brand/LICENSE.md)).
