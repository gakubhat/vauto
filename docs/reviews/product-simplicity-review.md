# Product Simplicity Review — Rider and Driver Experience

## Overall verdict

**The core function is clear and suitable for mid-sized towns:**

> **Share pickup → enter destination → see drivers’ prices → choose one → tell the driver a 4-digit code → pay the driver directly.**

WhatsApp, Kannada-first messages, buttons, no app installation, no password, and no online payment are all good decisions.

However, **the complete experience is not yet simple enough for a fully self-service launch**. The booking itself is fine; several steps around it create unnecessary confusion.

This review considers the product from the perspective of riders and auto drivers who are familiar with WhatsApp but may not be comfortable with apps, maps, technical words, or long instructions.

## What I would simplify before launch

### 1. Make rider registration almost invisible

Currently, a new rider must choose a language, choose Rider/Driver, type their name, and then tap Book.

**Simpler:**

- Choose language once.
- Tap **Book an auto**.
- Go directly to pickup.
- Use the WhatsApp profile name, or make the name optional later.

Typing a name does not help the rider get an auto.

Also provide an easy **“Wrong option? Go back”** path. A mistaken tap on Driver currently leads into a long driver-registration process and requires office assistance to correct.

### 2. Keep location verification, but make it more forgiving

The pickup pin is necessary for matching, so it should **not** be removed. But this will probably be the hardest step for new users.

Make the experience:

- **Pickup:** “Where should the auto come? Share your current location.”
- **Destination:** typing should be the primary option—“Type where you are going, for example: Bus Stand.” Map sharing can remain optional.
- Show **Help / Call us** visibly when someone is stuck at pickup—not only Cancel.
- If location sharing fails repeatedly during field testing, add buttons for familiar places such as Bus Stand, Railway Station, Market, and major auto stands. These places can have stored coordinates, so matching still works.

Do not simply accept an unverified typed pickup; that can result in no drivers being found.

### 3. Make choosing a price easier

At present, the complete quote list is resent whenever another driver quotes. This can produce many messages and several similar-looking lists.

A simpler approach:

- Show the first price immediately:
  **“Ramesh quoted ₹70.”**
  `[Book for ₹70] [Wait for more] [Cancel]`
- When several drivers respond:
  **“Lowest price: ₹70.”**
  `[Book for ₹70] [Other prices]`
- Avoid sending another complete list for every new quote. Provide an updated summary after a short interval or when the rider asks for other prices.
- Show the vehicle number **after selection**. Before selection, price, driver name, and optionally rating are enough.

This preserves rider choice and price transparency. The platform should **not** automatically assign the cheapest driver without the rider tapping to accept.

### 4. Make cancellation immediate

Currently:

> Cancel → Confirm → Choose reason → possibly type a reason

That is too much when a rider booked accidentally or a driver needs to withdraw quickly.

**Better:**

> Cancel → Confirm → Cancelled

Then optionally ask for a reason, with buttons only. The trip should be cancelled or reopened for other drivers **before** asking for analytics information.

Use explicit labels such as **“Yes, cancel trip”** and **“Keep my auto”**, rather than only Yes/No.

### 5. Simplify the end of the ride—and change the silence rule

This is the most important issue.

Currently, after the driver marks the rider as dropped:

- The rider must answer Yes/No.
- A typed destination can trigger another location request.
- A rating request follows.
- If the rider does not respond within 24 hours, the trip becomes disputed and can block another booking.

For this audience, silence may mean no battery, no network, or not understanding the message. **Silence should not be treated as a dispute.**

Recommended behavior:

- When the driver taps **Rider dropped**, the ride stops blocking both parties.
- Send: **“Has your trip finished?”**
  `[Yes, completed] [Report a problem]`
- Only **Report a problem** opens a dispute.
- No response receives a reminder and eventually becomes “unconfirmed,” **not disputed**.
- An ongoing support issue should not prevent a future booking after the physical ride has ended.
- Remove routine post-ride location sharing from the normal flow. Request location only when it helps investigate an actual problem.
- Keep rider-to-driver rating optional with a visible **Skip**.
- Remove driver-to-rider rating for launch; it does not currently help the driver complete the ride or decide whether to quote.

Also, replace the generic **No** button with **Report a problem**. “No” is too easy to tap accidentally and does not explain the consequence.

### 6. Use assisted driver onboarding during the pilot

Self-registration currently asks for name, vehicle number, base location, radius, Aadhaar front, Aadhaar back, and selfie.

For the initial town launch, the existing **office-assisted onboarding** is the better experience:

- Meet drivers at auto stands.
- Verify them in person.
- Set their location and a sensible default coverage radius.
- Send one short Kannada welcome explaining:
  **“Trip requests will come here. Tap ‘Quote’ and send your price. Free for now.”**

If self-signup remains available, keep the initial conversation to name, vehicle number, and current location. Let the office handle verification and radius configuration.

When several trips are open, require the driver to tap **Quote** beneath the intended trip. A bare “70” followed by another trip-selection question is more confusing.

## Two trust issues to fix

These do not add normal-path steps, but they are important:

### 1. A selected driver may never tap “on the way” or “arrived”

Add automatic reminders and then offer **Find another auto**. Do not leave the rider waiting indefinitely until they work out that they must cancel or call.

### 2. Repeat the agreed price after assignment

The assigned-auto message should contain:

- “Auto booked”
- Driver and vehicle
- **Agreed fare: ₹70**
- **Pay the driver directly**
- Phone number
- Four-digit pickup code

Say **“Auto is coming”** only after the driver actually taps “On the way.”

## Recommended launch experience

### Rider

1. Choose Kannada or English once.
2. Tap **Book an auto**.
3. Share pickup.
4. Type destination.
5. Confirm details.
6. Tap a price to accept it.
7. Receive driver, vehicle, agreed fare, phone number, and four-digit code.
8. Tell the driver the code and pay directly after the ride.
9. Optionally rate; report a problem only if needed.

### Driver

1. Office completes setup once.
2. Receive a trip and tap **Quote**.
3. Send a number such as `70`.
4. If selected, tap **On the way**.
5. Tap **Arrived** and enter the rider’s four numbers.
6. Tap **Rider dropped** at the destination.

No mandatory post-ride rating or cancellation-reason process.

## Language and human support

- Have a native Kannada speaker review the actual messages with local riders and drivers, not only with office staff.
- Prefer familiar action words over terms such as “lead,” “quote window,” “assigned,” and “disputed.”
- Use **“Report a problem”** instead of **“No”** when the result is a dispute.
- Replace instructions such as **“Send DONE”** with **“Tap Rider dropped”** when a button is already available.
- Do not promise an immediate office callback unless staff can reliably provide it.
- Configure a staffed helpline and reliable office alerts before launch. The current design notes that office alerts can be dropped outside WhatsApp’s 24-hour messaging window; until that is fixed, a help request may never reach a person.

## What should not be removed

- Pickup coordinates
- Trip confirmation
- Rider acceptance of the quoted price
- Driver verification
- The four-digit pickup code
- Reciprocal phone-number reveal
- Human help and problem reporting
- Direct rider-to-driver payment

Keeping scheduling and the post-ride fare check switched off initially is also the right decision.

## Additional launch-critical rider checks

The detailed rider review identified several concrete failure cases that should be included in the launch review.

### Do not claim drivers were contacted when messages were rejected

The rider-facing driver count can currently include messages that WhatsApp rejected. Only count sends that WhatsApp actually accepted.

- If no request was sent successfully, immediately say **“We could not send your request”** and offer **Try again / Help**.
- Do not make the rider wait 30 minutes and then report **“No autos responded.”**
- Even after successful sending, say **“Request sent to N nearby drivers; no auto is booked yet.”** Sending a request does not mean a driver saw it or is coming.

### Keep the pickup code available throughout pickup

The four-digit code currently expires one hour after driver selection. Although documented as a scheduled-trip issue, this can also affect an immediate booking when pickup takes more than an hour.

- Keep the code valid while the trip is still assigned or arrived.
- Repeat the code when the driver arrives and whenever the rider asks for trip status.
- Say **“Check the auto number, then tell the driver these four numbers when you are ready to start.”**
- If repeated wrong attempts lock the driver out, notify the rider and create a support request too; do not leave the rider uninformed at pickup.

### Use one consistent trip card

Assignment, arrival, and status messages should consistently provide the information and actions the rider needs:

- Driver and vehicle
- Agreed fare
- Phone number
- Four-digit pickup code
- Cancel and Help

Put the price first in quote rows, such as **“₹70 · Ramesh”**, so a long driver name cannot cause the price to be cut off. Repeat the agreed fare at assignment, arrival, and completion.

### Make every exit and return path visible

- Show **Cancel / Help** on the first pickup screen, not only after the rider makes a mistake.
- If the rider declines cancellation, restore the same quote list or trip card they were viewing.
- After successful cancellation, show **Book again / Help**, not only “Trip cancelled.”
- Provide **Change details** on the confirmation screen so a wrong pin does not require starting over.
- Show Help on waiting, assigned, in-progress, completion, and retry screens.

### Remove confusing confirmation details

- Show distance with its unit, such as **“About 2.4 km.”**
- Never show raw decimal coordinates when an address cannot be found; use **“Pickup pin shared”** instead.
- Remove the ambiguous **“Somewhere nearby”** footer.
- Add a short explanation: **“Drivers quote their own prices. You choose. Pay the driver directly; VAuto does not collect the fare.”**

### Review search duration with local response data

The defaults allow a 30-minute quote window followed by another 30-minute selection deadline. A rider can accept an early quote immediately, so this is not always a 60-minute wait, but it is still too ambiguous for **Book now**.

- State what the rider should expect and what happens next.
- Use local driver-response data to choose a shorter immediate-booking window rather than assuming 30 minutes is acceptable.
- Keep the final selection deadline short; it is cleanup, not another waiting period.
- For one quote, provide a single acceptance button instead of requiring the rider to open a list.

### Make support failures impossible to hide

- Never display **“call: -”** when the helpline is unset; use the no-number Help fallback.
- Ensure an open help request cannot remain invisible merely because the first office alert failed.
- Test Help outside WhatsApp’s 24-hour messaging window.
- Do not promise that sending any message will repair a failed conversation unless it actually does so.

### Kannada wording checks for native review

- At assignment, say the auto is booked—not that the driver is already coming.
- While searching, say **“We are looking for an auto”**, not wording that sounds as though it is already booked.
- At arrival, explicitly tell the rider to speak the four numbers, not type them.
- Replace the formal **“Marked as disputed”** with **“We have noted your problem; our office will call.”**
- Use natural, consistent Kannada for From/To.
- Check every button and list row on real devices for truncation; shorten the Kannada text rather than cutting off a sentence.
- Use the newly selected language for the language-change acknowledgement.
- When a Book button is visible, do not also teach the rider to type “Hi.”

## Recommended launch priority

1. Make driver-contact reporting and human-help delivery reliable.
2. Change the silence-to-dispute and post-ride blocking rules.
3. Keep the pickup code valid and visible until the ride starts; add driver-no-show recovery.
4. Make cancellation immediate; collect reasons optionally afterward.
5. Remove routine post-ride location collection and driver-to-rider rating from the main flow.
6. Simplify quote messages and keep explicit rider acceptance.
7. Add the agreed fare, direct-payment instruction, pickup code, Cancel, and Help to a consistent trip card.
8. Launch with office-assisted driver onboarding and a reliable human helpline.
9. Field-test the Kannada messages and location-sharing step with local users.

## Bottom line

The core product does not need redesign. Remove optional data collection from the critical path, simplify quote selection and cancellation, and stop treating user silence as a dispute.

Before public launch, test with approximately five local riders and five drivers without coaching them. Watch especially for location sharing, quote selection, and the pickup code. The human helpline and office alerts must also be reliable—otherwise Help is only a button, not a real fallback.
