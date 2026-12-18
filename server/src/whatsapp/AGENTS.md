# server/src/whatsapp/AGENTS.md

Everything that shapes an outbound WhatsApp message.

Parent: `server/AGENTS.md`.

## Files

| File | Purpose |
|---|---|
| `spec.ts` | The `OutMessage` union - the transport contract (`text`, `buttons`, `list`, `location`, `location_request`, `cta_url`) |
| `api.ts` | The WhatsApp adapter: renders an `OutMessage` into a Meta payload, plus the template transport. `setTransport()`/`setTemplateTransport()` are the test seams |
| `i18n.ts` | Kannada-first copy: `T: Record<string, { en, kn }>`, `Lang = 'kannada' \| 'english'`, `t(key, lang)` |
| `templates.ts` | Every message builder (783 lines), grouped by audience |

## Hard rules

- **Flow code emits the spec, never a WhatsApp payload.** New message shapes go
  in `spec.ts` + `api.ts`; `server/src/state` only ever imports templates.
- **Label caps**: reply buttons 20 chars, list rows 24, section titles 24. Meta
  rejects the whole message if a section title is too long.
- **A missing i18n key renders the raw id as the button.** Add every new key to
  both `en` and `kn`.
- Kannada copy still needs review by a native speaker.

## Copy rules (Kannada)

Short spoken Kannada, not literary Kannada - a low-literacy rider is the reader (D-048).

- **Keep the English word when that is what people say**: WhatsApp, auto, pickup, drop, location, code, cancel, book, and the drivers' "office" (ಆಫೀಸ್).
- **Prefer active and concrete**: "ಚಾಲಕರಿಗೆ ಹೇಳಿದ್ದೇವೆ", not "ವಿನಂತಿ ಕಳುಹಿಸಲಾಗಿದೆ". A driver "gets a fare" (ಬಾಡಿಗೆ ಸಿಕ್ಕಿತು), not "gets a trip" (ಪ್ರಯಾಣ ಸಿಕ್ಕಿತು).
- **Avoid literary words**: ಗಮ್ಯಸ್ಥಾನ, ಲಭ್ಯ, ಇಚ್ಛೆ, ಪ್ರದೇಶ, ಕಛೇರಿ (swept on 2026-12-18).
- **Names are labels, never gendered**: "the rider", not "she" - in English too.
- No assumed gender, no passive bureaucracy, one idea per line.

`server/tests/whatsapp.test.ts` guards all of the above - every button key
exists, no label exceeds a cap, list rows fit, money formatting. It needs no
database, so run it freely.

## Managing the size

`templates.ts` and `i18n.ts` are both over the ~300-line split point. If you add
to them, split by domain (rider / driver / trip / kyc / office) or move each
locale to its own JSON file. The label-cap test follows whatever structure you
choose, so keep its assertions intact.
