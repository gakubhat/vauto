# Real-device round - how WhatsApp really renders our messages, 2026-12-18

One scripted exchange, the same bot messages read on a real Android phone
(rider) and on web.whatsapp.com (driver), then compared with the emulator at
`/emu`.

**Setup**: server on :3100 (`scripts/dev-device.sh --local`), ngrok tunnel to
Meta, local Supabase. Rider = the attached Samsung (number +919448267561, a
seeded driver flipped to rider by the office role override). Driver =
+918553466561 on web WhatsApp, seeded as an approved Dharwad driver. Bot =
VAuto Dev (+91 89517 66561). Session data is disposable.

## What was exchanged
`hi` from web -> language buttons; `hi` from the phone -> rider menu; Book an
auto -> pickup list -> Railway Station -> drop list -> typed "Jubilee Circle"
-> did-you-mean -> confirm card -> Book now; driver typed `70`; rider accepted
the quote -> assignment on both sides; rider cancelled to close the trip.

## Render comparison

| Message | Real client | Emulator | Difference |
|---|---|---|---|
| Buttons (menu, did-you-mean, confirm, assignment) | Body, then full-width reply buttons stacked under it; bold/italic markdown rendered | Same shape | Close enough |
| **List** (pickup, drop, quote list) | Body plus **one button** ("See places" / "Pick an auto"); the rows live in a **bottom sheet**: section titles as headers, rows as a bold title line plus a grey description line; the rider taps a row (radio) and then **Send** | Every row drawn inline in the bubble as its own button, `title - description` joined on one line, one tap sends | **The big one**: the emulator shows a list as a pile of buttons, the real client hides it behind one button and a sheet |
| List row title cap | Titles wrap/shorten inside the sheet; the 24-char cap is a Meta limit, not visible truncation here | No cap enforced in the UI | Emulator should truncate at the same caps so an over-long label is caught by eye |
| Template (driver outside the 24h window) | Plain text template, **no buttons**: "New trip from Railway Station to Jubilee Circle. 850 m away, Now. Reply with your price in rupees, e.g. 70." | The interactive spec (buttons + rows) is always drawn | The emulator cannot show a template's real shape; a driver with no open window sees text only |
| Phone number | Label line ("Call"), then the number alone on its own line (auto-linked) | Same | Fine |
| Driver assignment card | "You got the trip - Rider chose your ₹70" - the nameless rider falls back to the English word **Rider** | Same template | Product bug: the caller passes `'Rider'`, so a Kannada driver gets an English word inside Kannada copy |
| Timestamps / ticks | Time under each bubble, delivered ticks | Time only | Minor |

## Takeaways to apply
1. Emulator: render a list as the body + one button that opens a sheet; two-line rows; truncate titles at the Meta caps. - **applied** (`render.js`, `style.css`).
2. Product: a nameless rider must fall back in the reader's language (`your rider` / `ನಿಮ್ಮ ಪ್ರಯಾಣಿಕ`), not a hard-coded English `Rider`. - **applied** (`matching.ts` now passes the empty name; the template's language-aware fallback handles it).
3. Real clients differ in ways the emulator cannot show (templates outside the window, ticks, the native location sheet) - record those here instead of trying to clone them.

## Two rounds, roles swapped

**Round 1 - phone as rider, web as driver: completed.** Full happy path:
onboarding (profile name taken silently, orientation rendered), booking, a
driver quote, acceptance, on-the-way, arrived, code, drop, rider confirm and
rating. Renders recorded above.

**Round 2 - phone as driver, web as rider: partial.** Reset with
`npm run seed`, the phone number created and approved as a driver through the
office API, the web number left as a plain rider. The web rider's onboarding
rendered correctly (welcome, language, role, orientation with the profile name
"gakubhat"), but after the first pickup list sheet the web client stopped
accepting automated input (the composer ignored keystrokes, the sheet did not
reopen), so the booking was not completed. No product conclusion from round 2 -
it is a limit of driving WhatsApp Web, not evidence about the bot.

**Other findings from the rounds**
- The driver's OTP prompt said "her"/"she" for a male rider (UX-067, fixed).
- The phone number was in the seed as a driver, so its rider session also got
  its own lead - the role override does not remove a number from the matching
  pool. The seed no longer contains that number.

