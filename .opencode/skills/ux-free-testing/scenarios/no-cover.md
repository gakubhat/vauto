# no-cover - nobody can serve the pickup

**Cast**: one rider.

**Setup**: before booking, find a pickup with an empty audience:
`tools.emu.audience({ lat, lng, phone: '<rider>' })` returning no drivers. Use a
landmark far from every driver base, or a point outside the town.

**Beats**
1. Rider: onboard, book that pickup with a typed destination.

**Observe**
- Whether the rider is told immediately ("no autos cover this area") instead
  of being made to wait out the quote window.
- What the message offers: Try again, Change details, Cancel?
- Whether the copy distinguishes "nobody covers it" from "nobody responded".
