# Findings - S11 area-only drop and a typed place (Divya), 2026-12-18

No new issues.

## What worked well
- The area-only option is labelled twice: "✅ Use City Centre" with "Area only - no pin" under it.
- The confirm card for an area drop shows no distance (correct - there is no pin), and the driver lead says "City Centre (area)" / "ನಗರ ಮಧ್ಯ (ಪ್ರದೇಶ)" with no drop distance.
- The did-you-mean echoes the place in the rider's language; Yes stores the place's pin and distance, and No keeps the typed text (`suggest_text`) without setting any drop - the picker comes back, exactly as documented in edge case 26.
