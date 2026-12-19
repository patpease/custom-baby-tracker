# Features and roadmap

What the tracker does today, what's planned, and what's only an idea. Each
item is in exactly one of these states:

| Status | Means |
|---|---|
| ✅ **Built** | In `main`, covered by the tests, works on the phones today. |
| 🗺 **Planned** | Agreed and next in line, but **not built**. No code yet. |
| 💡 **Idea** | Not planned and **not built**. Open to a proposal. |

Want to help? See [Contributing](#contributing) at the end.

## ✅ Built

Everything in this table is in the app now.

| Area | Features |
|---|---|
| Foundation | Device pairing (no accounts), two named caregivers, Settings (phones, names, units), the baby's profile with pronouns, live sync between phones, a first-run Welcome screen |
| Log | Bottles (breast milk or formula), nursing (sides, optional live timer), pumping (left / right / both), diapers (colour, consistency), activities, sleep (nap or night, where, with AAP safe-sleep notes). Offline queue, edit, back-date, Undo, restart a timer stopped by mistake |
| Milk stash | Chilling → Chilled (the pitcher), Frozen → Thawing → Chilled; freezer bags by purpose (feeding, bath, sick, other); CDC time limits with warnings |
| Today | Time since the last feed, amount fed against a daily target (with confetti when it's met), diapers, pumped today, the next nursing side, asleep or awake, medicine cards, fever alert, next checkup |
| Reports | Day (24-hour timeline), Week (seven strips and totals), Month (calendar), averages over full days, trend charts with table views, and a monthly recap that plays as slides and shares as a GIF |
| Growth | Home and doctor measurements on the WHO 3rd–97th percentile curves, with pinch-to-zoom |
| Milestones | The CDC "Learn the Signs. Act Early." checklists (2–24 months) and newborn firsts, with dates, notes, photos and stickers |
| Health | Medicines (set times, every N hours or as needed, with reminders); temperatures with the AAP fever rules by age; doctor visits from the AAP well-child schedule (questions, notes, measurements, screenings); vaccines against the AAP 2026 schedule |
| Reminders | Web Push: feeds, pumping, a timer left running, medicines, the monthly recap |
| Siri | Shortcuts that log a bottle, pumping, a diaper, sleep or a medicine, and read a status |
| Themes | Three friends with their own art and colours: Ellie the elephant (lilac), Leo the lion (blue), Honey the bear (yellow); a bow for a girl, none for a boy; the home-screen icon set at build time; a Claude Code skill (`/new-theme`) for making more |
| Data | Nightly backup to a private GitHub repo (`backup-repo/`), Download a backup, restore into an empty tracker, import from Huckleberry |

## 🗺 Planned (not built yet)

Next, in this order, based on AAP guidance (HealthyChildren.org and the
Bright Futures schedule). None of these exist in the app yet.

| # | Area | What it would add | AAP basis | From | Status |
|---|---|---|---|---|---|
| 1 | Iron | A prompt near 4 months to ask about iron; given through Medicines | Breastfed babies: 1 mg/kg a day from 4 months until iron-rich foods | ~4 months | Not started |
| 2 | Teeth | First tooth and each tooth after it; first dental visit; fluoride varnish | Teething 4–7 months; dentist by 12 months or within 6 months of the first tooth; varnish every 6 months to age 5; rice-sized smear of fluoride toothpaste under 3 | From ~4 months | Not started |
| 3 | Solids and allergens | First foods; each common allergen (peanut, egg, dairy, sesame…) with any reaction | Solids about 6 months; don't delay allergens | ~6 months | Not started |

## 💡 Ideas (not planned, not built)

None of these exist in the app, and none is scheduled. A pull request or
issue that takes one on is welcome; talk it through in an issue first for
anything large.

| Idea | What it would be | What to know first |
|---|---|---|
| Sleep prediction | Suggest the next sleep window from past sleep, feeds and age | Would need an AI service. It must be off by default, use each family's own key set as a secret in their own Cloudflare account (never in the repo or the app), and send nothing anywhere until a family turns it on. |
| More caregivers | Grandparents or a nanny with their own phones | Caregivers are two fixed slots (`a`, `b`) today; this touches pairing, tagging and the recap. |
| Home Screen widget | Last fed, fed against the target, a running timer | Web apps can't add widgets, so this needs a separate widget app with a read-only key scoped like the Siri keys. |

## Decisions worth knowing

- **Logging defaults:** "just finished", with last-used amounts filled in, so
  most logs take two taps.
- **Nursing** is entered after the feed by default (the side it started on,
  both sides or one, minutes optional); the live timer is optional and keeps
  the screen on. The next feed starts on the other side.
- **Diapers:** wet, dirty, or both in one entry. Colour (black after the first
  days, red and white/grey flagged) and consistency.
- **Units:** pick the unit on each input; stored metric with the typed unit
  kept; reports convert to the defaults in Settings.
- **Reports** are for the family only; there is no pediatrician summary.
- **No zoom:** the home-screen app never zooms by accident; iPhone's own
  Accessibility Zoom still works.
- **iPhone limits:** a web app gets no Lock Screen widget, Live Activity,
  Watch app or Apple Health. Web Push (iOS 16.4+, home-screen apps) and Siri
  through a Shortcut that calls the API do work.

## Contributing

Pull requests are welcome. Every one is reviewed by the maintainers before it
reaches `main`; nothing merges on its own. How it works:

1. **Pick something.** A 🗺 Planned row (in order) or a 💡 Idea, or a fix. For
   anything large, open an issue first so the approach can be agreed.
2. **Build it the repo's way.** [`CLAUDE.md`](../CLAUDE.md) holds the rules
   (privacy, units, offline queue, migrations, icons, pronouns). Working in
   Claude Code? It reads that file for you.
3. **Check it.** `npm test && npm run build`, and look at UI changes at 390 px
   in light and dark mode. The Check workflow runs the same on every pull
   request.
4. **Open the pull request** and fill in the template. When it merges, move
   its row in this file from Planned or Ideas to Built in the same pull
   request.

Details: [`CONTRIBUTING.md`](../CONTRIBUTING.md).
