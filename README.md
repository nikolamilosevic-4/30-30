# Road to 30/30

A 3D study application with Google sign-in, private academic and research progress, and a shared study group.

## Hosting

GitHub Actions builds and deploys changes pushed to `main` to GitHub Pages. Enable **Settings → Pages → Source → GitHub Actions**. The intended URL is `https://nikolamilosevic-4.github.io/30-30/`.

Only application source and original visual assets are published here. University-derived curriculum catalogs are loaded from authenticated Supabase storage after sign-in. Personal saves and PDFs are never stored in this repository. The publishable Supabase key in the browser is public by design; database authorization is enforced by RLS and authenticated RPCs.

## Development

Use Node 22+, `npm ci`, then `npm run dev`. Enable online mode using `?online=1` on localhost. Registered Google credentials and an allowed localhost OAuth redirect are required to load the private catalog. `npm run lint`, `npm run typecheck`, and `npm run build` validate the public application.

## Personal data

Each Google account owns one profile. Other group members see only the profile name, avatar and comparison percentages. Progress, journals, attachments, exam information and preferences remain private. Export a personal backup from Manage my profile. Importing an existing local backup binds it to your authenticated account and preserves the original local save.

Local development source histories, original course documents and private test fixtures are maintained outside this public release repository.

