# Satisium Assets Operations Runbook

## 1. Media Encoding Recipes

**H.264 MP4 (fast-start, silent web preview):**
```bash
ffmpeg -i input.mov -c:v libx264 -crf 26 -preset slow -pix_fmt yuv420p -movflags +faststart -an output.mp4
```

**VP9 WebM (smaller alternative):**
```bash
ffmpeg -i input.mov -c:v libvpx-vp9 -crf 32 -b:v 0 -an output.webm
```

**WebP Image (`-q 82`):**
```bash
cwebp -q 82 input.png -o output.webp
```

## 2. Immutable Cache-Busting Workflow

All `/<scope>/*` routes ship `Cache-Control: public, max-age=31536000, immutable`.
1. Add the updated asset with a versioned suffix: e.g. `hero-v2.mp4`.
2. Update all downstream product references to point to `hero-v2.mp4`.
3. Once no live pages reference the old file, delete `hero.mp4` in a follow-up PR.
Never modify an existing media file in place (`Asset Guard` CI blocks it).

## 3. Cloudflare Pages & DNS Setup

- **Deployment method:** GitHub Actions + Wrangler v4 Direct Upload (`.github/workflows/deploy.yml` calling `satisium/.github/.github/workflows/deploy-pages.yml@v1`). Uses `0/500` Cloudflare build quota; Cloudflare automatic branch deployments are disabled.
- **Directory:** `public` (static upload, `run-build: false`, `pre-deploy-cmd: "node scripts/validate-assets.mjs"`)
- **Preview deployments:** `None` (production `main` only)
- **Custom domain DNS (Cloudflare Free DNS):** `CNAME` record `assets` -> `satisium-assets.pages.dev` (Proxied)
- **Mandatory `public/404.html` rule:** `public/404.html` must exist so Cloudflare Pages serves a real `404` status (with `noindex`) for missing or deleted assets instead of falling back to `index.html`.

## 4. Repo Size Governance (`1.5 GB` R2 Trigger & History Squash)

Current `.git` baseline: `169 MiB`.

- **When `.git` approaches `1.5 GB`:** Migrate heavy video/archive scopes to Cloudflare R2 behind a Worker or custom subdomain, keeping `satisium-assets` for lightweight edge assets.
- **Annual Orphan-History Squash (if `.git` bloats from deleted media):**
  ```bash
  git checkout --orphan clean-main
  git add -A
  git commit -m "chore: squash asset history"
  git branch -M clean-main main
  git push -f origin main
  ```
  *(Temporarily disable branch protection for `main` only during the force-push, then re-enable immediately.)*
