# Satisium Sponsors Manifest (`manifest.json`)

Strictly static, ₹0 sponsor slot feed served from `https://assets.satisium.com/sponsors/manifest.json`.

## Slot Schema

Each entry in `slots[]` has:

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | `string` | Unique sponsor slot identifier (e.g., `"acme-q1-2027"`). |
| `scope` | `string` | Target scope: `"product:<id>"` \| `"group:<id>"` \| `"ecosystem:satisium"`. |
| `placement` | `string` | UI placement key (e.g., `"sponsor-slab"`). |
| `title` | `string` | Short headline. |
| `description` | `string` | Concise 1-line copy. |
| `cta` | `string` | Call-to-action button/link label. |
| `href` | `string` | HTTPS destination URL. |
| `activeFrom` | `string` | ISO-8601 date (`YYYY-MM-DD`) when the slot activates. |
| `activeUntil` | `string` | ISO-8601 date (`YYYY-MM-DD`) when the slot expires. |

## Resolution Fallback Order

Consumer apps resolve the first active slot (`activeFrom <= now <= activeUntil`) in order:

1. `product:<id>`
2. `group:<id>`
3. `ecosystem:satisium`
4. App house card fallback
