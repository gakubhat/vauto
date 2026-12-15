# Findings - Ramesh Naik (driver)

## Lead card gives pickup distance but not trip/drop distance
- **Did:** read the new-trip card: "ರೈಲ್ವೆ ನಿಲ್ದಾಣ (1.8 km ದೂರದಲ್ಲಿ)" / Railway Station (1.8 km away).
- **Expected:** some idea of how long the ride is, so I can price it - the card shows only how far the pickup is from me.
- **Got:** pickup distance (1.8 km) only; nothing about the distance to Jubilee Circle.
- **State:** idle -> quote sent
- **Severity:** confusing (I priced from memory of the route, not from anything the card told me).

## "Press 'Say price' or send your own price" - two ways to do the same thing
- **Did:** typed "100" instead of pressing the "ಬೆಲೆ ಹೇಳಿ" button.
- **Expected:** either way works.
- **Got:** it worked - "Your ₹100 price has been sent to the rider."
- **State:** idle -> quote sent
- **Severity:** papercut (the button and typing do the same thing; I was not sure if pressing the button would let me enter a number or send a fixed one).

## No confirmation of what happens next
- **Did:** sent a price.
- **Expected:** maybe a hint like "waiting for the rider to pick you" or "other drivers may also quote".
- **Got:** only "your price was sent to the rider", then silence.
- **State:** idle
- **Severity:** papercut (I do not know if I should wait, or how long).

## Trip-end message does not confirm the trip or the fare
- **Did:** pressed "ಪ್ರಯಾಣಿಕರನ್ನು ಬಿಟ್ಟೆ" (I dropped the rider) after the ride.
- **Expected:** something like "trip completed - ₹100, collect cash from the rider" or a ride summary/rating.
- **Got:** a generic welcome: "ವಿಆಟೋ ಬಳಸಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದ! ಮತ್ತೆ ಆಟೋ ಬೇಕಾದಾಗ 'ಹಾಯ್' ಅಥವಾ 'Hi' ಎಂದು ಕಳುಹಿಸಿ..." (Thanks for using VAuto! Send Hi when you need an auto again...).
- **State:** ride_in_progress -> idle
- **Severity:** confusing (the same message a brand-new user gets on first contact - I cannot tell whether my trip actually closed or whether I will still be paid ₹100).

## Code asked for in chat, but the code only exists on the rider's phone
- **Did:** arrived, and the bot said "ask the rider for the 4-digit code and send it."
- **Expected:** maybe the rider is prompted to send it, or a "code sent to rider" hint.
- **Got:** I had to message the rider myself on her number and wait. It worked (she sent 1664), but the bot gave no hint that I should contact her directly, or what to do if she does not answer.
- **State:** awaiting_ride_otp
- **Severity:** papercut
