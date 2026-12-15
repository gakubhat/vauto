# silent-rider - the rider stops answering after assignment

**Cast**: a rider (any idle phone) and an active driver.

**Setup**: default settings, or `npm run ux:settings -- --quote 1 --pick 1` if
you want to reach the timeouts.

**Beats**
1. Rider books; driver quotes; rider accepts.
2. The director stops prompting the rider (the phone is "put down").
3. Driver: start, arrive, ask for the code, wait, then try a second time.
4. Director: optionally bring the rider back later ("sorry, I was away").

**Observe**
- What the driver is told while the code never comes; does he have an escape?
- Whether the rider's phone gets reminders, and what they say.
- What happens at the pick deadline / 24h silence (needs short settings).
