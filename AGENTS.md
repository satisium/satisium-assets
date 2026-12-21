# AGENTS.md — `satisium-assets` Rules

- **CDN Root:** All public CDN media MUST live under `public/<registered-scope>/` (`brand`, `shared`, `ui`, `ease`). Never place media at repo root.
- **Scope Registration:** Never add a new top-level folder in `public/` without registering it in `scopes.json` AND adding its `/<scope>/*` `immutable` rule in `public/_headers`.
- **Immutable Cache Law:** Never overwrite an existing live media file in place. Always create a versioned filename (`-v2.<ext>`).
- **Hard Bans:** Never commit files `> 15 MiB`, banned raw formats (`.mov`, `.bmp`, `.psd`, `.tiff`, `.wav`, `.avi`, `.raw`, `.ai`, `.fig`), non-`kebab-case` paths, or Git LFS pointers.
- **Verification:** Always run `node scripts/validate-assets.mjs` before opening or updating a PR.

## AI Session & Issue-Linkage Protocol

- **PR Issue Linkage (CI-enforced):** Every PR body must include `Closes #N`, `Fixes #N`, or `Refs #N` (or apply the `no-issue` label for standalone maintenance).
- **Model / Effort Gate:** Before each new slice, recommend switching thinking effort (`Low` for git/docs/verification, `Medium` for bounded refactors, `High` for architecture/debugging).
- **Session Receipt:** After merging a slice, print a 5-line receipt: Merged PR, Key Changes, Verification, Next Step, and Recommended Effort.
