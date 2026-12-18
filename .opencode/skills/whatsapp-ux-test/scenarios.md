# Scenario catalog - Dharwad emulator

Each scenario is one persona run. Keep the steps at the level of intent; the
exact button ids come back in the bot's reply and are what you tap with
`emu_send({ kind: 'button', id, title })` (or `kind: 'list'`).

This is a living list: when a run finds a path that is not covered here, append
a scenario (see "Keeping the catalog current" in `SKILL.md`).

## Cast

The Dharwad seed has 8 riders and 8 approved drivers, all starting idle.

| Role | People (phone) |
|---|---|
| Riders | Anita Desai (+919980000001), Kiran Bhat (…002), Meena Joshi (…003), Prakash Rao (…004), Ravi Shetty (…005), Divya Pai (…006), Sunil Gouda (…007), Shruti Kulkarni (…008) |
| Drivers | Ramesh Naik (+919990000001), Suresh Patil (…002), Mahesh Kulkarni (…003), Lakshmi Hegde (…004), Basava Reddy (…005), Ganga Shetty (…006), Irfan Mulla (…007), Savita Kamble (…008) |

Run `emu_users` for the live list. Use `emu_state` before starting: a phone with
a live trip or a half-finished flow is not a clean start.

Useful Dharwad places (all landmarks in the seed): Railway Station, New Bus
Stand, Jubilee Circle, Court Circle, CBT / Old Bus Stand, KCD Circle, KUD Main
Gate, SDM Hospital.

---

## S1 - First-time rider, little English

**Persona**: Asha, 40, speaks Kannada, reads a little English, has never used
the bot. Patience: 8 wrong turns.
**Phone**: a fresh number (nothing in the database), so onboarding runs.
**Goal**: book an auto from Railway Station to Jubilee Circle.

**Steps**
1. `hi`.
2. Tap Kannada.
3. Tap the rider role.
4. (No name step since 2026-12-17 - the WhatsApp profile name is stored silently, D-046; the orientation text comes right after the role tap.)
5. Tap Book an auto.
6. Tap Railway Station (or page with More places first - that is part of the test).
7. Type the destination: `Jubilee Circle`.
8. Tap Book now.

**Watch**: how many screens before a driver is even asked; language mixing;
whether the pickup list is overwhelming; whether a typed destination is
accepted; whether anything explains what happens after booking.

---

## S2 - Rider who taps the wrong thing

**Persona**: Ravi, distracted, taps before reading. **Phone**: +919980000005.
**Goal**: book, get confused, recover.

**Steps**
1. `hi`, then Book an auto.
2. Open More places, then go back to the first page if there is a way.
3. Send plain text where a location is expected (`where is this`).
4. Tap Cancel booking, then start again.
5. This time share a location from the picker instead of a landmark.

**Watch**: recovery from a wrong input; whether cancel actually frees the
rider; whether a stale `pending_trip_id` blocks the second attempt; whether the
location picker explains what it wants.

---

## S3 - Two-sided happy path (real time)

**Personas**: Sunil (rider, +919980000007) and Suresh (driver, +919990000002).
**Setup**: open both panes with `emu_open`. No live trips on either phone.
**Goal**: a complete ride, from both sides.

**Steps**
1. Rider: `hi` → Book an auto → a landmark → destination text → Book now.
2. Driver: `emu_read` the driver phone to see the lead; tap Quote (or reply
   with `70` if the bot accepts a bare amount).
3. Rider: read the quote list; accept Suresh's quote.
4. Driver: On the way → Arrived.
5. Rider: read the chat for the 4-digit pickup code.
6. Driver: send the code → then `DONE`.
7. Rider: Yes, the driver dropped me → rate or skip.

**Watch**: both sides' copy at each step; the same code and fare everywhere;
the driver card on the rider side (name, vehicle, phone); what the driver sees
before and after accepting; whether either side is told something the other was
not.

---

## S4 - Driver on the road

**Persona**: Ramesh, replies in a hurry, often with bare numbers.
**Phone**: +919990000001. Needs a rider booking first (use another idle rider,
for example +919980000003).

**Steps**
1. Rider books with a landmark and a destination.
2. Driver: open the lead, tap Quote, send `70`.
3. Rider accepts.
4. Driver: tap Arrived without tapping On the way first (out of order).

**Watch**: out-of-order handling; short replies (`70`) understood; what a
driver sees when there is more than one lead.

---

## S5 - Driver who never replies

**Persona**: a rider with drivers who stay silent. **Phone**: +919980000006.
**Goal**: see what the rider is told when nobody quotes.

**Steps**
1. Book a trip and do not act as any driver.
2. Read the rider's messages; try Cancel, then book again.

**Watch**: does the rider know they are waiting; is there an escape; does
"no auto nearby" copy appear when it should; does the cancel flow work. Do not
wait for the quote window to expire - that is the flow suites' job.

---

## S6 - Driver onboarding

**Persona**: Basavaraj, 35, auto driver, Kannada speaker, new to the bot.
**Phone**: a fresh number, so signup runs.
**Goal**: get set up.

**Steps**
1. `hi` → Kannada → driver role.
2. Name → vehicle number → share a base location in Dharwad.
3. Read the welcome message.

**Watch**: the welcome copy - does it say what happens next, what leads look
like and how to quote; is it too long; does anything promise something the
product does not do.

---

## S7 - Kannada-only rider

**Persona**: Meena, comfortable only in Kannada. **Phone**: +919980000003.
**Goal**: book a ride without ever seeing English.

**Steps**: `hi` → Kannada → Book an auto → landmark → destination in Kannada →
Book now.

**Watch**: English leaking into Kannada replies; Kannada labels that get cut
off; the destination text going into the trip unchanged.

---

## S8 - Paging the pickup list to the end

**Persona**: any rider who cannot find their landmark. **Phone**: any idle rider.
**Goal**: get back to page 0 after paging too far.

**Steps**
1. Book an auto.
2. Tap "More places" until the last page.
3. Try to get back: look for a back row, a cancel row, then type a place name.
4. See what the bot offers instead.

**Watch**: whether every page has an escape; whether a wrong typed input
re-offers the landmark list; where `landmark_page` ends up in `emu_state`.
The 2026-12-14 run found no back and no cancel on the last page; the
2026-12-18 run found Previous places / Back to town / Menu there, so check the
old note has not come back.

---

## S9 - Office approves a new driver, then he gets a lead

**Personas**: the office (admin dashboard), then the driver from S6.
**Setup**: `npm run local` is up - admin on :5173, API/emulator on :3000.

**Steps**
1. The new driver signs up (S6) and stays `pending`.
2. Office: log in to the dashboard → Drivers → filter `pending` → open him.
3. Approve from the KYC panel. Watch the WhatsApp message he gets.
4. Assign his **town** in the driver detail. (On 2026-12-14 approval alone left
   `area_id` null and he never received a lead.)
5. Rider books a trip near his base.
6. Driver: read the lead → tap Quote → send an amount.
7. Rider: the quote list should show him.

**Watch**: whether approval is enough for dispatch (it is not - town is also
needed); the lead copy; the approval message; whether the office had to do
anything the dashboard does not make obvious. Do not reuse this driver for
other scenarios afterwards.

---

### Note under S10 (2026-12-16)
A driver who wants to cancel but finds none of the four reasons fitting is stuck
holding the trip - the trip is only reopened once a reason is tapped (UX-045).

## S10 - Driver cancels after accepting

**Personas**: a rider (any idle rider) and a driver (any approved driver).
**Goal**: see both sides recover from a driver cancel.

**Steps**
1. Rider books; driver quotes; rider accepts.
2. Driver taps Cancel, confirms, picks a reason.
3. Read the driver's next messages and the rider's.

**Watch**: whether the cancelling driver is offered the same trip again; what
the rider is told and whether the new message carries a button (quote list or
Cancel); whether the rider's state goes back to `collecting_quotes` with a
usable escape.

---

## After each run

- `emu_state` for every phone used, to compare stored state with the story.
- Finish or cancel any live trip before reusing that phone.
- Write the findings file (see `SKILL.md`), including what went well.

---

## S11 - Area-only drop and a typed place

**Persona**: any rider. **Phone**: any idle rider.
**Goal**: drop at a whole area, and use the did-you-mean suggestion.

**Steps**
1. Book an auto -> a pickup place -> Choose area -> an area -> Use <area> (area only) -> Book now.
2. Start again, type a known place name at drop, tap Yes once (then finish or cancel)
   and No once.

**Watch**: whether the area-only drop is clear on the confirm card and the lead
(it has no pin and no distance); whether the suggested name is in the rider's
language; whether No keeps exactly what was typed; whether the pickup place is
offered again as a drop (UX-046).
