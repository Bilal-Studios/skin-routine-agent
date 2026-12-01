# Audience variants

The web demo is generic by default. Audience-specific builds (different colours, framing, copy, or
recorded transcript pointers) are applied strictly through configuration in `apps/web/src/variants/`.
Variants never modify `packages/core`, the safety rules `R1`–`R8`, or the MCP tool contracts
(see [`docs/PLAN.md`](PLAN.md) §1).

## Built-in variants

| Variant (`NEXT_PUBLIC_VARIANT`) | File | Framing |
|---|---|---|
| `generic` (default) | `apps/web/src/variants/generic.ts` | Neutral engineering demo (`Skin Routine Agent`) |
| `clinic` | `apps/web/src/variants/clinic.ts` | Generic dermatology clinic front-desk pre-visit intake (`Clinic Routine Intake`) |

An unset or unknown `NEXT_PUBLIC_VARIANT` value falls back to `generic`.

## How to add a variant

1. Create `apps/web/src/variants/<slug>.ts` exporting an object that satisfies `Theme`
   (defined and validated by `ThemeSchema` in `apps/web/src/variants/schema.ts`). You can spread
   `generic` and override only the fields that change:

   ```ts
   import { generic } from "./generic.ts";
   import type { Theme } from "./schema.ts";

   export const retail: Theme = {
     ...generic,
     identity: {
       ...generic.identity,
       name: "Counter Routine Helper",
       title: "Routine drafts checked before checkout",
     },
     color: {
       ...generic.color,
       light: { ...generic.color.light, accent: "#7A3E00", accentSoft: "#FAEDE0", focus: "#7A3E00" },
       dark: { ...generic.color.dark, accent: "#F2B880", accentSoft: "#3E2915", focus: "#F2B880" },
     },
   };
   ```

2. Register it in `VARIANTS` inside `apps/web/src/variants/index.ts`:

   ```ts
   export const VARIANTS = {
     generic,
     clinic,
     retail,
   } as const satisfies Record<string, Theme>;
   ```

3. Run the test suite. `apps/web/test/variants.test.ts` automatically validates every entry in
   `VARIANTS` against `ThemeSchema`:

   ```bash
   pnpm typecheck && pnpm lint && pnpm test
   ```

## Previewing a variant locally

Build and run the Next.js app with `NEXT_PUBLIC_VARIANT` (and optionally `NEXT_PUBLIC_BASE_PATH`):

```bash
NEXT_PUBLIC_VARIANT=clinic NEXT_PUBLIC_BASE_PATH=/clinic-intake \
  pnpm --filter @skin-routine-agent/web build

NEXT_PUBLIC_VARIANT=clinic NEXT_PUBLIC_BASE_PATH=/clinic-intake \
  pnpm --filter @skin-routine-agent/web start -p 3917
```

Open `http://127.0.0.1:3917/clinic-intake`.

## Deploying a variant under its own slug

Per decision D4 (`docs/PLAN.md` §11), each deployed variant lives under its own subpath on
`demo.bilalstudio.com/<slug>`.

1. Create a Vercel project pointing at the same repository with Root Directory set to `apps/web`.
2. Set two environment variables on that Vercel project:
   - `NEXT_PUBLIC_VARIANT=<variant-name>` (e.g. `clinic`)
   - `NEXT_PUBLIC_BASE_PATH=/<slug>` (default `/skin-routine-agent`)
3. `apps/web/next.config.ts` sets Next.js `basePath` from `NEXT_PUBLIC_BASE_PATH`, and
   `resolveVariant()` rewrites the canonical URL, OG image path, `/mcp` endpoint URL, `llms.txt`
   link, and `/.well-known/mcp.json` link to match the slug automatically.
4. Point `demo.bilalstudio.com/<slug>/:path*` to the variant's Vercel deployment (via domain
   routing or rewrite rules on the host project).

## Known follow-ups

Tracked in [`docs/BACKLOG.md`](BACKLOG.md):

- **Per-variant OG image:** currently all variants share `apps/web/public/og.png`. Generating an
  OG image per variant from its theme tokens is a follow-up.
- **Per-variant web fonts:** `next/font/google` requires static literal loader options in
  `apps/web/src/app/fonts.ts`, so changing `theme.type` alone does not load a new Google Font
  family until `fonts.ts` is generated or updated alongside the variant.
