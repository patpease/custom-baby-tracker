# Contributing

Thanks for helping. This tracker holds families' most private records, so
every change is reviewed by the maintainers before it reaches `main`.
Nothing merges on its own.

## What to work on

[`docs/PLAN.md`](docs/PLAN.md) shows what's ✅ Built, 🗺 Planned (next, in
order) and 💡 Ideas. Bug fixes, accessibility fixes and new themes
(`/new-theme`, see `.claude/skills/new-theme/SKILL.md`) are always welcome.
For anything large, open an issue first so we can agree the approach before
you build it.

## Ground rules

These come from [`CLAUDE.md`](CLAUDE.md), which has the full list.

- **Privacy first.** Family data goes nowhere but the family's own Cloudflare
  account: no analytics, trackers, third-party scripts, fonts or images
  (the CSP enforces it). A feature that needs an outside service must be off by
  default and use the family's own key, kept as a secret in their own
  account.
- **No secrets, no real data.** Never commit keys, tokens, setup codes,
  backups or a real family's entries, names or photos. Tests use made-up
  data.
- **iPhone home-screen app.** Check it works in Safari standalone mode; see
  the iOS limits in `docs/PLAN.md`.
- **The repo's patterns:** totals are computed, not stored; amounts are
  stored in metric; schema changes are new files in `migrations/`; every write
  records a change; text about the baby uses the pronoun tokens; medical
  content follows published AAP, CDC or WHO guidance, cited in a comment.

## Before you open a pull request

```bash
npm test && npm run build
```

- Add or update tests for rules in `shared/`.
- Look at UI changes at 390 px wide in light and dark mode, and in more than
  one theme if you touched colours or art. Add screenshots to the pull
  request.
- If your change builds something from `docs/PLAN.md`, move its row to ✅
  Built in the same pull request.

The Check workflow runs the tests and the build on every pull request. It has
read-only access and no secrets.

## License

By contributing you agree your work is released under the [MIT License](LICENSE).
