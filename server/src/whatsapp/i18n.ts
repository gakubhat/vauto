/**
 * Kannada-first copy. English provided for riders and drivers who switch.
 *
 * NOTE: Kannada strings need review by a native speaker before launch.
 */

export type Lang = 'kannada' | 'english';

type Entry = { en: string; kn: string };

export const T: Record<string, Entry> = {
  // Shared
  welcome: { en: 'Welcome to VAuto!', kn: 'ವಿಆಟೋಗೆ ಸ್ವಾಗತ!' },
  role_prompt: {
    en: 'Welcome! Are you here to book an auto, or are you an auto driver?',
    kn: 'ನಮಸ್ಕಾರ! ನೀವು ಆಟೋ ಬುಕ್ ಮಾಡಲು ಬಂದಿದ್ದೀರಾ ಅಥವಾ ನೀವು ಆಟೋ ಚಾಲಕರಾ?',
  },
  role_rider: { en: 'Book an auto', kn: 'ಆಟೋ ಬುಕ್ ಮಾಡಿ' },
  role_driver: { en: 'I am a driver', kn: 'ನಾನು ಚಾಲಕ' },
  skip: { en: 'Skip', kn: 'ಬಿಡಿ' },
  yes: { en: 'Yes', kn: 'ಹೌದು' },
  no: { en: 'No', kn: 'ಇಲ್ಲ' },
  report_problem: { en: 'Report a problem', kn: 'ಸಮಸ್ಯೆ ತಿಳಿಸಿ' },
  yes_cancel_trip: { en: 'Yes, cancel trip', kn: 'ಹೌದು, ರದ್ದುಮಾಡಿ' },
  keep_auto: { en: 'Keep my auto', kn: 'ನನ್ನ ಆಟೋ ಇರಲಿ' },
  cancel: { en: 'Cancel', kn: 'ರದ್ದುಗೊಳಿಸಿ' },
  // Pickup and a driver's base must be a real location: matching runs on
  // coordinates. No "or type it" here - that is what left riders and drivers
  // invisible to each other.
  location_hint_select: {
    en: 'Tap the button below to share your location.',
    kn: 'ಕೆಳಗಿನ ಬಟನ್ ಒತ್ತಿ ನಿಮ್ಮ ಲೊಕೇಶನ್ ಹಂಚಿಕೊಳ್ಳಿ.',
  },
  // The re-prompt after a typed pickup. Deliberately different from the first
  // prompt: an identical re-send looks like the bot did not hear them.
  need_location: {
    en: "Your auto needs your exact spot so a nearby driver can find you. Tap the button below to share it - typing the area name won't work here.",
    kn: 'ನಿಮ್ಮ ಆಟೋ ಸಿಗಲು ನಿಮ್ಮ ನಿಖರವಾದ ಸ್ಥಳ ಬೇಕು. ಕೆಳಗಿನ ಬಟನ್ ಒತ್ತಿ ಅದನ್ನು ಹಂಚಿಕೊಳ್ಳಿ - ಸ್ಥಳದ ಹೆಸರು ಟೈಪ್ ಮಾಡಿದರೆ ಆಗುವುದಿಲ್ಲ.',
  },
  pickup_options: {
    en: 'Stuck? You can cancel this booking.',
    kn: 'ಸಮಸ್ಯೆಯೇ? ಈ ಬುಕಿಂಗ್ ಅನ್ನು ರದ್ದುಮಾಡಬಹುದು.',
  },
  need_base_location: {
    en: 'Please tap the button below and select where you wait.',
    kn: 'ದಯವಿಟ್ಟು ಕೆಳಗಿನ ಬಟನ್ ಒತ್ತಿ ನೀವು ಕಾಯುವ ಲೊಕೇಶನ್ ಆಯ್ಕೆ ಮಾಡಿ.',
  },
  // Drop may be typed: drivers read the description and quote from local
  // knowledge, and an approximate destination is better than none.
  location_hint_type: {
    en: 'Type the area name, or pick a place from the list.',
    kn: 'ಸ್ಥಳದ ಹೆಸರು ಬರೆಯಿರಿ, ಅಥವಾ ಪಟ್ಟಿಯಿಂದ ಸ್ಥಳ ಆರಿಸಿ.',
  },
  language_menu: { en: 'Choose your language', kn: 'ನಿಮ್ಮ ಭಾಷೆ ಆಯ್ಕೆ ಮಾಡಿ' },
  language_set: { en: 'Language set.', kn: 'ಭಾಷೆ ಆಯ್ಕೆಯಾಗಿದೆ.' },

  // Rider signup
  ask_name: { en: "What's your name?", kn: 'ನಿಮ್ಮ ಹೆಸರು ಏನು?' },
  // The closing * must not touch a letter, or WhatsApp shows the asterisks.
  confirm_name: { en: 'Is your name *{name}*?', kn: 'ನಿಮ್ಮ ಹೆಸರು *{name}* ಹೌದಾ?' },
  change: { en: 'Change', kn: 'ಬದಲಿಸಿ' },
  rider_ready: {
    en: 'You are all set! Tap below to book an auto whenever you need one.',
    kn: 'ಎಲ್ಲ ಸಿದ್ಧವಾಗಿದೆ! ಆಟೋ ಬೇಕಾದಾಗ ಕೆಳಗಿನ ಬಟನ್ ಒತ್ತಿ.',
  },
  book_auto: { en: 'Book an auto', kn: 'ಆಟೋ ಬುಕ್ ಮಾಡಿ' },
  rider_menu: { en: 'What would you like to do?', kn: 'ನೀವು ಏನು ಮಾಡಲು ಬಯಸುತ್ತೀರಿ?' },
  menu_help: { en: 'Help', kn: 'ಸಹಾಯ' },
  menu_language: { en: 'Language', kn: 'ಭಾಷೆ' },
  menu_title: { en: 'Menu', kn: 'ಮೆನು' },
  open_menu: { en: 'Open menu', kn: 'ಮೆನು ತೆರೆಯಿರಿ' },
  more: { en: 'More', kn: 'ಇನ್ನಷ್ಟು' },
  more_menu_body: {
    en: 'More options - change town, language, or reach the office.',
    kn: 'ಇನ್ನಷ್ಟು ಆಯ್ಕೆಗಳು - ಪಟ್ಟಣ, ಭಾಷೆ ಬದಲಿಸಿ ಅಥವಾ ಆಫೀಸ್‌ಗೆ ಕರೆ ಮಾಡಿ.',
  },
  more_menu_title: { en: 'Options', kn: 'ಆಯ್ಕೆಗಳು' },
  open_more: { en: 'See options', kn: 'ಆಯ್ಕೆಗಳನ್ನು ನೋಡಿ' },

  // City choice
  choose_city: {
    en: 'Which town are you in? Pick the nearest one.',
    kn: 'ನೀವು ಯಾವ ಪಟ್ಟಣದಲ್ಲಿದ್ದೀರಿ? ಹತ್ತಿರದ ಒಂದನ್ನು ಆರಿಸಿ.',
  },
  choose_city_title: { en: 'Your town', kn: 'ನಿಮ್ಮ ಪಟ್ಟಣ' },
  city_not_listed: { en: 'Not listed', kn: 'ಪಟ್ಟಿಯಲ್ಲಿಲ್ಲ' },
  city_set: { en: 'Town set to {city}.', kn: 'ಪಟ್ಟಣ {city} ಎಂದು ಆಯ್ಕೆಯಾಗಿದೆ.' },
  change_city: { en: 'Change city', kn: 'ಪಟ್ಟಣ ಬದಲಿಸಿ' },
  my_name: { en: 'My name', kn: 'ನನ್ನ ಹೆಸರು' },
  // First-run orientation for a rider, right after choosing "Book an auto".
  orientation_hi: { en: 'Hi {name}, welcome to VAuto!', kn: 'ನಮಸ್ಕಾರ {name}, VAuto ಗೆ ಸ್ವಾಗತ!' },
  orientation_hi_anon: { en: 'Hi, welcome to VAuto!', kn: 'ನಮಸ್ಕಾರ, VAuto ಗೆ ಸ್ವಾಗತ!' },
  orientation_body: {
    en: "Your town's autos are in your WhatsApp.\n\nBook an auto in 3 simple steps:\n\n*1. Choose pickup and drop*\nTap Share my location if you are at the pickup, or pick a saved place.\n\n*2. Drivers send their price*\nNearby drivers are asked; each one quotes what they want.\n\n*3. Pick one and ride*\nChoose a price, tell the driver the code, and pay him directly.",
    kn: 'ನಿಮ್ಮ ಪಟ್ಟಣದ ಆಟೋಗಳು ನಿಮ್ಮ WhatsApp ನಲ್ಲೇ ಇವೆ.\n\n3 ಸುಲಭ ಹಂತಗಳಲ್ಲಿ ಆಟೋ ಬುಕ್ ಮಾಡಿ:\n\n*1. ಪಿಕಪ್ ಮತ್ತು ಡ್ರಾಪ್ ಆರಿಸಿ*\nನೀವು ಪಿಕಪ್ ಸ್ಥಳದಲ್ಲೇ ಇದ್ದರೆ ನನ್ನ ಲೊಕೇಶನ್ ಹಂಚಿ ಒತ್ತಿ, ಇಲ್ಲದಿದ್ದರೆ ಸ್ಥಳ ಆರಿಸಿ.\n\n*2. ಚಾಲಕರು ಬೆಲೆ ಕಳುಹಿಸುತ್ತಾರೆ*\nಹತ್ತಿರದ ಚಾಲಕರಿಗೆ ಹೇಳುತ್ತೇವೆ; ಪ್ರತಿಯೊಬ್ಬರೂ ತಮ್ಮ ಬೆಲೆ ಹೇಳುತ್ತಾರೆ.\n\n*3. ಒಂದನ್ನು ಆರಿಸಿ ಪ್ರಯಾಣ ಮಾಡಿ*\nಬೆಲೆ ನೋಡಿ ಆರಿಸಿ, ಕೋಡ್ ಚಾಲಕನಿಗೆ ಹೇಳಿ, ಬಾಡಿಗೆ ನೇರವಾಗಿ ಅವನಿಗೆ ಕೊಡಿ.',
  },
  not_listed_reply: {
    en: "Thanks - we've noted you want autos in your town. We're not there yet, so we can't take bookings for it now. If you know the town's name, type it (or tap Skip).",
    kn: 'ಧನ್ಯವಾದ - ನಿಮ್ಮ ಪಟ್ಟಣದಲ್ಲಿ ಆಟೋ ಬೇಕೆಂದು ಗಮನಿಸಿದ್ದೇವೆ. ಇನ್ನೂ ಅಲ್ಲಿ ಸೇವೆ ಇಲ್ಲ, ಹಾಗಾಗಿ ಈಗ ಬುಕಿಂಗ್ ಸಾಧ್ಯವಿಲ್ಲ. ಪಟ್ಟಣದ ಹೆಸರು ಗೊತ್ತಿದ್ದರೆ ಟೈಪ್ ಮಾಡಿ (ಅಥವಾ ಬಿಡಿ ಒತ್ತಿ).',
  },
  not_listed_thanks: {
    en: "Thanks - we've noted it. When autos start in your town, you'll hear from us here.",
    kn: 'ಧನ್ಯವಾದ - ಗಮನಿಸಿದ್ದೇವೆ. ನಿಮ್ಮ ಪಟ್ಟಣದಲ್ಲಿ ಆಟೋ ಸೇವೆ ಆರಂಭವಾದಾಗ ಇಲ್ಲೇ ತಿಳಿಸುತ್ತೇವೆ.',
  },
  outside_city: {
    en: 'Your location is outside {city}. Please choose again.',
    kn: 'ನಿಮ್ಮ ಸ್ಥಳ {city} ವ್ಯಾಪ್ತಿಯ ಹೊರಗಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಆಯ್ಕೆ ಮಾಡಿ.',
  },
  in_other_city: {
    en: 'You look like you are in {city}. Switch to {city}?',
    kn: 'ನೀವು {city} ನಲ್ಲಿದ್ದೀರಿ ಎನಿಸುತ್ತದೆ. {city} ಗೆ ಬದಲಿಸುವುದೇ?',
  },
  switch_yes: { en: 'Switch', kn: 'ಬದಲಿಸಿ' },
  switch_no: { en: 'Stay', kn: 'ಇರಲಿ' },

  // Landmark pickup
  choose_place: {
    en: 'Where should the auto come? Pick a place, choose an area, or share your location.',
    kn: 'ಆಟೋ ಎಲ್ಲಿಗೆ ಬರಬೇಕು? ಸ್ಥಳ ಆರಿಸಿ, ಏರಿಯಾ ಆರಿಸಿ, ಅಥವಾ ಲೊಕೇಶನ್ ಹಂಚಿ.',
  },
  choose_place_title: { en: 'Pickup', kn: 'ಪಿಕಪ್' },
  open_places: { en: 'See places', kn: 'ಸ್ಥಳಗಳನ್ನು ನೋಡಿ' },
  more_places: { en: 'More places', kn: 'ಇನ್ನಷ್ಟು ಸ್ಥಳಗಳು' },
  prev_places: { en: 'Previous places', kn: 'ಹಿಂದಿನ ಸ್ಥಳಗಳು' },
  share_my_location: { en: 'Share my location', kn: 'ನನ್ನ ಲೊಕೇಶನ್ ಹಂಚಿ' },
  no_landmarks: {
    en: 'No saved places in your town yet. Share your location instead.',
    kn: 'ನಿಮ್ಮ ಪಟ್ಟಣದಲ್ಲಿ ಇನ್ನೂ ಸ್ಥಳಗಳಿಲ್ಲ. ಬದಲಾಗಿ ನಿಮ್ಮ ಲೊಕೇಶನ್ ಹಂಚಿ.',
  },

  // Rider booking
  ask_pickup: {
    en: 'Where should the auto come?',
    kn: 'ಆಟೋ ಎಲ್ಲಿಗೆ ಬರಬೇಕು?',
  },
  ask_drop: {
    en: 'Where are you going?',
    kn: 'ನೀವು ಎಲ್ಲಿಗೆ ಹೋಗುತ್ತೀದ್ದೀರಾ?',
  },
  drop_options: {
    en: 'Or type the area name.',
    kn: 'ಅಥವಾ ಸ್ಥಳದ ಹೆಸರು ಟೈಪ್ ಮಾಡಿ.',
  },
  choose_drop_place: {
    en: 'Where are you going? Pick a place, choose an area, or type the area name.',
    kn: 'ನೀವು ಎಲ್ಲಿಗೆ ಹೋಗುತ್ತಿದ್ದೀರಿ? ಸ್ಥಳ ಆರಿಸಿ, ಏರಿಯಾ ಆರಿಸಿ, ಅಥವಾ ಸ್ಥಳದ ಹೆಸರು ಬರೆಯಿರಿ.',
  },
  choose_drop_title: { en: 'Destination', kn: 'ಎಲ್ಲಿಗೆ ಹೋಗಬೇಕು?' },
  choose_area: { en: 'Choose area', kn: 'ಏರಿಯಾ ಆರಿಸಿ' },
  choose_area_desc: { en: 'Places grouped by area', kn: 'ಏರಿಯಾದ ಪ್ರಕಾರ ಸ್ಥಳಗಳು' },
  actions: { en: 'Actions', kn: 'ಕ್ರಿಯೆಗಳು' },
  choose_area_title: { en: 'Areas', kn: 'ಏರಿಯಾಗಳು' },
  open_areas: { en: 'See areas', kn: 'ಏರಿಯಾಗಳನ್ನು ನೋಡಿ' },
  back: { en: 'Back', kn: 'ಹಿಂದೆ' },
  back_to_town: { en: 'Back to town', kn: 'ಪಟ್ಟಣಕ್ಕೆ ಹಿಂದೆ' },
  back_to_areas: { en: 'Back to areas', kn: 'ಏರಿಯಾಗಳಿಗೆ ಹಿಂದೆ' },
  places_in_area: { en: 'Pickup - places in {area}', kn: 'ಪಿಕಪ್ - {area} ನಲ್ಲಿನ ಸ್ಥಳಗಳು' },
  places_in_area_drop: {
    en: 'Destination - places in {area}',
    kn: 'ಎಲ್ಲಿಗೆ - {area} ನಲ್ಲಿನ ಸ್ಥಳಗಳು',
  },
  use_area: { en: 'Use {area}', kn: '{area} ಬಳಸಿ' },
  area_only_desc: { en: 'Area only - no pin', kn: 'ಏರಿಯಾ ಮಾತ್ರ - ಪಿನ್ ಇಲ್ಲ' },
  town_level: { en: 'Town', kn: 'ಪಟ್ಟಣ' },
  no_places_here: {
    en: 'No places here yet. You can still use the area.',
    kn: 'ಇಲ್ಲಿ ಇನ್ನೂ ಸ್ಥಳಗಳಿಲ್ಲ. ಏರಿಯಾ ಬಳಸಬಹುದು.',
  },
  // At pickup the area itself is not a valid answer, so do not promise it.
  no_places_here_pickup: {
    en: 'No places here yet. Try another area, or go back.',
    kn: 'ಇಲ್ಲಿ ಇನ್ನೂ ಸ್ಥಳಗಳಿಲ್ಲ. ಬೇರೆ ಏರಿಯಾ ನೋಡಿ ಅಥವಾ ಹಿಂದೆ ಹೋಗಿ.',
  },
  near_place: { en: 'near {place}', kn: '{place} ಹತ್ತಿರ' },
  near_place_area: { en: 'near {place}, {area}', kn: '{place}, {area} ಹತ್ತಿರ' },
  same_as_pickup: {
    en: 'That is your pickup - choose a different destination.',
    kn: 'ಅದು ನಿಮ್ಮ ಪಿಕಪ್ - ಬೇರೆ ಸ್ಥಳ ಆರಿಸಿ.',
  },
  place_removed: {
    en: 'That place was removed - pick another.',
    kn: 'ಆ ಸ್ಥಳ ತೆಗೆದುಹಾಕಲಾಗಿದೆ - ಬೇರೆ ಆರಿಸಿ.',
  },
  // The closing * must not touch a letter, or WhatsApp shows the asterisks.
  did_you_mean: { en: 'Did you mean *{name}*?', kn: 'ನೀವು *{name}* ಎಂದು ಅಂದಿದ್ದೀರಾ?' },
  which_place: { en: 'Which one did you mean?', kn: 'ನೀವು ಯಾವುದನ್ನು ಅಂದಿದ್ದೀರಿ?' },
  pick_one: { en: 'Pick one', kn: 'ಒಂದನ್ನು ಆರಿಸಿ' },
  keep_typed: { en: 'Keep what I typed', kn: 'ನಾನು ಬರೆದದ್ದೇ ಇರಲಿ' },
  yes_that_one: { en: 'Yes', kn: 'ಹೌದು' },
  no_keep_typing: { en: 'No', kn: 'ಇಲ್ಲ' },
  cannot_use_area_pickup: {
    en: 'For pickup, share your location or pick a place.',
    kn: 'ಪಿಕಪ್‌ಗೆ ನಿಮ್ಮ ಲೊಕೇಶನ್ ಹಂಚಿ ಅಥವಾ ಸ್ಥಳ ಆರಿಸಿ.',
  },
  confirm_card: {
    en: '*From*\n{pickup}\n\n*To*\n{drop}{distance}\n\n_Next: drivers send their prices - you pick one._',
    kn: '*ಇಂದ*\n{pickup}\n\n*ಗೆ*\n{drop}{distance}\n\n_ಮುಂದೆ: ಚಾಲಕರು ಬೆಲೆ ಕಳುಹಿಸುತ್ತಾರೆ - ನೀವು ಒಂದನ್ನು ಆರಿಸಿ._',
  },
  confirm_distance: { en: '\n\n_About {distance}_', kn: '\n\n_ಸುಮಾರು {distance}_' },
  quote_explain: {
    en: 'Drivers quote their own prices. You choose. Pay the driver directly; VAuto does not collect the fare.',
    kn: 'ಚಾಲಕರು ತಮ್ಮ ಬೆಲೆ ಹೇಳುತ್ತಾರೆ. ನೀವು ಆರಿಸಿ. ನೇರವಾಗಿ ಚಾಲಕರಿಗೆ ಪಾವತಿಸಿ; VAuto ಹಣ ತೆಗೆದುಕೊಳ್ಳುವುದಿಲ್ಲ.',
  },
  book_now: { en: 'Book now', kn: 'ಈಗಲೇ ಬುಕ್ ಮಾಡಿ' },
  cancel_booking: { en: 'Cancel booking', kn: 'ಬುಕಿಂಗ್ ರದ್ದುಮಾಡಿ' },
  // At pickup nothing is booked yet, so the same action is honestly a menu.
  menu_row: { en: 'Menu', kn: 'ಮೆನು' },
  schedule: { en: 'Schedule', kn: 'ಮುಂಗಡವಾಗಿ ಬುಕ್ ಮಾಡಿ' },
  change_pickup: { en: 'Change pickup', kn: 'ಪಿಕಪ್ ಬದಲಿಸಿ' },
  change_drop: { en: 'Change drop', kn: 'ಡ್ರಾಪ್ ಬದಲಿಸಿ' },
  schedule_slot: { en: 'When should the auto come?', kn: 'ಆಟೋ ಯಾವಾಗ ಬರಬೇಕು?' },
  choose_time: { en: 'Choose time', kn: 'ಸಮಯ ಆಯ್ಕೆಮಾಡಿ' },
  today: { en: 'today', kn: 'ಇಂದು' },
  tomorrow: { en: 'tomorrow', kn: 'ನಾಳೆ' },
  schedule_hour: { en: 'What time?', kn: 'ಯಾವ ಸಮಯ?' },
  schedule_overnight_note: {
    en: "Early-morning pickup. We'll offer this to drivers tonight — a driver isn't guaranteed, so please keep a backup. We'll tell you if nobody takes it.",
    kn: 'ಮುಂಜಾನೆ ಪ್ರಯಾಣ. ಇಂದು ರಾತ್ರಿಯೇ ಚಾಲಕರಿಗೆ ತಿಳಿಸುತ್ತೇವೆ — ಚಾಲಕ ಸಿಗುವುದು ಖಚಿತವಲ್ಲ, ದಯವಿಟ್ಟು ಪರ್ಯಾಯ ವ್ಯವಸ್ಥೆ ಇಟ್ಟುಕೊಳ್ಳಿ. ಯಾರೂ ತೆಗೆದುಕೊಳ್ಳದಿದ್ದರೆ ನಾವು ತಿಳಿಸುತ್ತೇವೆ.',
  },
  schedule_at_risk: {
    en: 'No driver has taken your {time} pickup yet. Please arrange another way to get there.',
    kn: 'ನಿಮ್ಮ {time} ಪ್ರಯಾಣವನ್ನು ಇನ್ನೂ ಯಾವ ಚಾಲಕರೂ ತೆಗೆದುಕೊಂಡಿಲ್ಲ. ದಯವಿಟ್ಟು ಬೇರೆ ವ್ಯವಸ್ಥೆ ಮಾಡಿಕೊಳ್ಳಿ.',
  },

  // Quotes
  finding_auto: {
    en: 'Finding an auto. We will message you as drivers quote - if nobody replies, we will tell you.',
    kn: 'ಆಟೋ ಹುಡುಕಲಾಗುತ್ತಿದೆ. ಚಾಲಕರು ಬೆಲೆ ಹೇಳಿದಾಗ ನಿಮಗೆ ಸಂದೇಶ ಬರುತ್ತದೆ - ಯಾರೂ ಉತ್ತರಿಸದಿದ್ದರೆ ನಾವು ತಿಳಿಸುತ್ತೇವೆ.',
  },
  finding_auto_told: {
    en: 'Request sent to {count} nearby drivers; no auto is booked yet. Wait here - as they quote, their prices appear. If nobody replies, we will message you. You can cancel below.',
    kn: 'ಹತ್ತಿರದ {count} ಚಾಲಕರಿಗೆ ಹೇಳಿದ್ದೇವೆ; ಇನ್ನೂ ಆಟೋ ಬುಕ್ ಆಗಿಲ್ಲ. ಇಲ್ಲೇ ಕಾಯಿರಿ - ಅವರು ಬೆಲೆ ಹೇಳಿದಂತೆ ನಿಮಗೆ ಇಲ್ಲಿ ತಿಳಿಯುತ್ತದೆ. ಯಾರೂ ಉತ್ತರಿಸದಿದ್ದರೆ ನಾವು ನಿಮಗೆ ತಿಳಿಸುತ್ತೇವೆ. ಬೇಕಿಲ್ಲದಿದ್ದರೆ ಕೆಳಗೆ ರದ್ದು ಮಾಡಿ.',
  },
  finding_auto_told_one: {
    en: 'Request sent to 1 nearby driver; no auto is booked yet. Wait here - its price appears as soon as it quotes. If nobody replies, we will message you. You can cancel below.',
    kn: 'ಹತ್ತಿರದ 1 ಚಾಲಕರಿಗೆ ಹೇಳಿದ್ದೇವೆ; ಇನ್ನೂ ಆಟೋ ಬುಕ್ ಆಗಿಲ್ಲ. ಇಲ್ಲೇ ಕಾಯಿರಿ - ಅವರು ಬೆಲೆ ಹೇಳಿದಂತೆ ನಿಮಗೆ ಇಲ್ಲಿ ತಿಳಿಯುತ್ತದೆ. ಯಾರೂ ಉತ್ತರಿಸದಿದ್ದರೆ ನಾವು ನಿಮಗೆ ತಿಳಿಸುತ್ತೇವೆ. ಬೇಕಿಲ್ಲದಿದ್ದರೆ ಕೆಳಗೆ ರದ್ದು ಮಾಡಿ.',
  },
  could_not_send: {
    en: 'We could not send your request. Please try again, or contact us.',
    kn: 'ಕಳುಹಿಸಲು ಆಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ, ಅಥವಾ ನಮಗೆ ಕರೆ ಮಾಡಿ.',
  },
  no_cover: {
    en: 'No autos cover this area right now. Try again in a little while.',
    kn: 'ಈ ಏರಿಯಾದಲ್ಲಿ ಈಗ ಯಾವ ಆಟೋವೂ ಇಲ್ಲ. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
  },
  quote_list_body: {
    en: '{count} autos quoted. Open the list and pick one.',
    kn: '{count} ಆಟೋದವರು ಬೆಲೆ ತಿಳಿಸಿದ್ದಾರೆ. ಪಟ್ಟಿಯಿಂದ ಒಂದನ್ನು ಆರಿಸಿ.',
  },
  quote_list_body_more: {
    en: '{count} autos quoted. Showing the cheapest {shown}. Open the list and pick one.',
    kn: '{count} ಆಟೋದವರು ಬೆಲೆ ತಿಳಿಸಿದ್ದಾರೆ. ಅತ್ಯಂತ ಕಡಿಮೆ ಬೆಲೆಯ {shown} ತೋರಿಸಲಾಗಿದೆ. ಪಟ್ಟಿಯಿಂದ ಒಂದನ್ನು ಆರಿಸಿ.',
  },
  quote_list_body_one: {
    en: '1 auto quoted. Open the list and pick one.',
    kn: '1 ಆಟೋ ಬೆಲೆ ಹೇಳಿದೆ. ಪಟ್ಟಿ ತೆರೆದು ಒಂದನ್ನು ಆರಿಸಿ.',
  },
  quote_wait_hint: {
    en: 'You asked {asked} drivers - more may reply while the request is open, or pick this one now.',
    kn: '{asked} ಚಾಲಕರಿಗೆ ಹೇಳಿದ್ದೇವೆ - ಇನ್ನಷ್ಟು ಬೆಲೆ ಬರಬಹುದು, ಅಥವಾ ಈಗಲೇ ಆರಿಸಿ.',
  },
  quote_wait_hint_one: {
    en: 'More may reply while the request is open - or pick this one now.',
    kn: 'ಇನ್ನಷ್ಟು ಬೆಲೆ ಬರಬಹುದು - ಅಥವಾ ಈಗಲೇ ಆರಿಸಿ.',
  },
  quote_list_closed: {
    en: 'Time to pick. Open the list and choose an auto.',
    kn: 'ಈಗ ಆರಿಸಿ. ಪಟ್ಟಿ ತೆರೆದು ಆಟೋ ಆಯ್ಕೆ ಮಾಡಿ.',
  },
  pick_auto: { en: 'Pick an auto', kn: 'ಒಂದು ಆಟೋ ಆರಿಸಿ' },
  quote_list_title: { en: 'Quotes', kn: 'ಬೆಲೆಗಳು' },
  // How a rating reads in the pick list; `{rating}` is the number. Swap this
  // for "Rating {rating}" if the star does not render on a target device.
  quote_rating: { en: '★{rating}', kn: '★{rating}' },
  // Shown where a rating would be, for a driver with none yet.
  new_driver: { en: 'New driver', kn: 'ಹೊಸ ಚಾಲಕ' },
  no_quotes: {
    en: 'No autos responded this time.',
    kn: 'ಈ ಬಾರಿ ಯಾವ ಆಟೋವೂ ಉತ್ತರಿಸಲಿಲ್ಲ.',
  },
  pick_timeout: {
    en: "We didn't hear back in time, so this trip was closed. Tap below to try again.",
    kn: 'ಸಮಯಕ್ಕೆ ಉತ್ತರ ಬರಲಿಲ್ಲ, ಹಾಗಾಗಿ ಈ ಪ್ರಯಾಣ ಮುಚ್ಚಲಾಗಿದೆ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಲು ಕೆಳಗೆ ಒತ್ತಿ.',
  },
  try_again: { en: 'Try again', kn: 'ಪುನಃ ಪ್ರಯತ್ನಿಸಿ' },
  change_details: { en: 'Change details', kn: 'ವಿವರ ಬದಲಿಸಿ' },

  // Trip
  assigned_rider: {
    // "Booked", not "on the way": the driver has not tapped On the way yet.
    // The number sits alone on its line in E.164: WhatsApp clients auto-link
    // that, and there is no tel: button on an interactive message (UX-035).
    en: '*Auto booked* - {name}\nAuto *{vehicle}*\n\n*Agreed fare:* {fare} - pay the driver directly\n*Call*\n{phone}\n\nThe driver will ask for this code - give it only to him\n*Code: {code}*',
    kn: '*ಆಟೋ ಬುಕ್ ಆಗಿದೆ* - {name}\nಆಟೋ *{vehicle}*\n\n*ಒಪ್ಪಿದ ಬಾಡಿಗೆ:* {fare} - ನೇರವಾಗಿ ಚಾಲಕರಿಗೆ ಪಾವತಿಸಿ\n*ಕರೆ*\n{phone}\n\nಚಾಲಕರು ಈ ಕೋಡ್ ಕೇಳುತ್ತಾರೆ - ಅವರಿಗೆ ಮಾತ್ರ ಹೇಳಿ\n*ಕೋಡ್: {code}*',
  },
  agreed_fare: { en: 'Agreed fare: {fare} - pay the driver directly.', kn: 'ಒಪ್ಪಿದ ಬಾಡಿಗೆ: {fare} - ನೇರವಾಗಿ ಚಾಲಕರಿಗೆ ಪಾವತಿಸಿ.' },
  driver_arrived: { en: '{name} has arrived.', kn: '{name} ಬಂದಿದ್ದಾರೆ.' },
  trip_started: { en: 'Trip started. Have a safe ride.', kn: 'ಪ್ರಯಾಣ ಆರಂಭವಾಗಿದೆ.' },
  done_confirm: { en: 'Did {name} drop you at your destination?', kn: '{name} ನಿಮ್ಮನ್ನು ಇಳಿಸಿದ್ದಾರಾ?' },
  disputed: {
    en: 'We have noted your problem. Our office will call you.',
    kn: 'ನಿಮ್ಮ ಸಮಸ್ಯೆಯನ್ನು ಗಮನಿಸಿದ್ದೇವೆ. ನಮ್ಮ ಆಫೀಸ್‌ನಿಂದ ಕರೆ ಬರುತ್ತದೆ.',
  },
  dispute_resolved: {
    en: 'Our office has reviewed your trip and closed it. You can book again whenever you like. Thanks for your patience.',
    kn: 'ನಮ್ಮ ಆಫೀಸ್ ನಿಮ್ಮ ಪ್ರಯಾಣವನ್ನು ಪರಿಶೀಲಿಸಿ ಮುಚ್ಚಿದೆ. ನೀವು ಯಾವಾಗ ಬೇಕಾದರೂ ಮತ್ತೆ ಬುಕ್ ಮಾಡಬಹುದು. ತಾಳ್ಮೆಗೆ ಧನ್ಯವಾದ.',
  },
  // The office closed the trip from the dashboard. The office is a person, so
  // say so plainly; the rider is not left waiting on a trip that is gone.
  office_cancelled: {
    en: 'Our office cancelled this trip. You can book again whenever you like.',
    kn: 'ನಮ್ಮ ಆಫೀಸ್ ಈ ಪ್ರಯಾಣವನ್ನು ರದ್ದು ಮಾಡಿದೆ. ನೀವು ಯಾವಾಗ ಬೇಕಾದರೂ ಮತ್ತೆ ಬುಕ್ ಮಾಡಬಹುದು.',
  },
  office_expired: {
    en: 'Our office closed this trip. You can book again whenever you like.',
    kn: 'ನಮ್ಮ ಆಫೀಸ್ ಈ ಪ್ರಯಾಣವನ್ನು ಮುಚ್ಚಿದೆ. ನೀವು ಯಾವಾಗ ಬೇಕಾದರೂ ಮತ್ತೆ ಬುಕ್ ಮಾಡಬಹುದು.',
  },
  office_completed: {
    en: 'Our office marked this trip complete. You can book again whenever you like.',
    kn: 'ನಮ್ಮ ಆಫೀಸ್ ಈ ಪ್ರಯಾಣವನ್ನು ಪೂರ್ಣಗೊಳಿಸಿದೆ. ನೀವು ಯಾವಾಗ ಬೇಕಾದರೂ ಮತ್ತೆ ಬುಕ್ ಮಾಡಬಹುದು.',
  },
  office_closed_driver: {
    en: 'Our office closed this trip. You are free for other trips.',
    kn: 'ನಮ್ಮ ಆಫೀಸ್ ಈ ಪ್ರಯಾಣವನ್ನು ಮುಚ್ಚಿದೆ. ನೀವು ಬೇರೆ ಪ್ರಯಾಣಗಳನ್ನು ತೆಗೆದುಕೊಳ್ಳಬಹುದು.',
  },
  rate_prompt: {
    en: 'Rate {name} - how was the ride? Tap a star, or send any message to skip.',
    kn: 'ಪ್ರಯಾಣದ ಅನುಭವದ ಕುರಿತು {name} ಗೆ ರೇಟಿಂಗ್ ಕೊಡಿ - ನಕ್ಷತ್ರ ಒತ್ತಿ, ಅಥವಾ ಬಿಡಲು ಯಾವುದೇ ಸಂದೇಶ ಕಳುಹಿಸಿ.',
  },
  thanks_rating: { en: 'Thanks for the rating!', kn: 'ರೇಟಿಂಗ್‌ಗೆ ಧನ್ಯವಾದ!' },
  cancel_confirm: { en: 'Cancel this trip?', kn: 'ಈ ಪ್ರಯಾಣ ರದ್ದು ಮಾಡುವುದೇ?' },
  cannot_cancel: {
    en: 'The trip has already started, so it cannot be cancelled.',
    kn: 'ಪ್ರಯಾಣ ಆರಂಭವಾಗಿದೆ, ರದ್ದು ಮಾಡಲು ಆಗುವುದಿಲ್ಲ.',
  },
  trip_status: {
    en: 'Your trip is {status}. {name} - {vehicle}. Call: {phone}{code}',
    kn: 'ನಿಮ್ಮ ಪ್ರಯಾಣ {status}. {name} - {vehicle}. ಕರೆ ಮಾಡಿ: {phone}{code}',
  },
  trip_status_code: { en: '\n\nPickup code: *{code}*', kn: '\n\nಪಿಕಪ್ ಕೋಡ್: *{code}*' },
  driver_no_show: {
    en: 'Your auto has not started yet. You can wait, or we can find another auto.',
    kn: 'ನಿಮ್ಮ ಆಟೋ ಇನ್ನೂ ಆರಂಭವಾಗಿಲ್ಲ. ಕಾಯಬಹುದು, ಅಥವಾ ನಾವು ಬೇರೆ ಆಟೋ ಹುಡುಕುತ್ತೇವೆ.',
  },
  find_another_auto: { en: 'Find another auto', kn: 'ಬೇರೆ ಆಟೋ ಹುಡುಕಿ' },
  rider_driver_locked: {
    en: 'Your driver could not start the ride. Our office has been informed and will help.',
    kn: 'ನಿಮ್ಮ ಚಾಲಕ ಪ್ರಯಾಣ ಆರಂಭಿಸಲಾಗಿಲ್ಲ. ನಮ್ಮ ಆಫೀಸ್‌ಗೆ ತಿಳಿಸಲಾಗಿದೆ, ಸಹಾಯ ಮಾಡುತ್ತದೆ.',
  },
  driver_arrived_code: {
    en: '{name} has arrived. Check the auto number, then tell the driver this code: *{code}*',
    kn: '{name} ಬಂದಿದ್ದಾರೆ. ಆಟೋ ನಂಬರ್ ನೋಡಿ, ನಂತರ ಚಾಲಕರಿಗೆ ಈ ಕೋಡ್ ಹೇಳಿ: *{code}*',
  },
  trip_status_open: { en: 'being booked', kn: 'ಬುಕ್ ಆಗುತ್ತಿದೆ' },
  trip_status_assigned: { en: 'assigned to a driver', kn: 'ಚಾಲಕರಿಗೆ ನಿಗದಿಯಾಗಿದೆ' },
  trip_status_arrived: { en: 'waiting for your pickup code', kn: 'ನಿಮ್ಮ ಕೋಡ್-ಗಾಗಿ ಕಾಯುತ್ತಿದೆ' },
  trip_status_in_progress: { en: 'in progress', kn: 'ನಡೆಯುತ್ತಿದೆ' },
  trip_status_disputed: { en: 'disputed', kn: 'ವಿವಾದಿತ' },
  no_active_trip: { en: 'You have no active trip.', kn: 'ಯಾವುದೇ ಪ್ರಯಾಣ ಚಾಲ್ತಿಯಲ್ಲಿ ಇಲ್ಲ.' },
  flow_error: {
    en: 'Sorry, something went wrong. Send any message to see the menu again.',
    kn: 'ಕ್ಷಮಿಸಿ, ಏನೋ ತಪ್ಪಾಗಿದೆ. ಮೆನು ಮತ್ತೆ ನೋಡಲು ಯಾವುದೇ ಸಂದೇಶ ಕಳುಹಿಸಿ.',
  },
  help_reply: {
    en: 'Need help? Call us: {phone}. We are happy to help.',
    kn: 'ಸಹಾಯ ಬೇಕೇ? ನಮಗೆ ಕರೆ ಮಾಡಿ: {phone}. ನಾವು ಸಹಾಯ ಮಾಡುತ್ತೇವೆ.',
  },
  help_no_number: {
    en: 'Reply here with your problem and our office will help you.',
    kn: 'ನಿಮ್ಮ ಸಮಸ್ಯೆಯನ್ನು ತಿಳಿಸಿ, ನಮ್ಮ ಆಫೀಸ್‌ನಿಂದ ಸಹಾಯ ನೀಡಲಾಗುತ್ತದೆ.',
  },
  help_driver_app: {
    en: 'You can also see nearby jobs in the driver app: {url}',
    kn: 'ಹತ್ತಿರದ ಕೆಲಸಗಳನ್ನು ಚಾಲಕರ ಆಪ್‌ನಲ್ಲೂ ನೋಡಬಹುದು: {url}',
  },

  // Driver app sign-in (the `LOGIN <code>` message)
  app_login_ok: {
    en: 'You are signed in. Go back to the app.',
    kn: 'ನೀವು ಒಳಗೆ ಬಂದಿದ್ದೀರಿ. ಆಪ್‌ಗೆ ಹಿಂತಿರುಗಿ.',
  },
  app_login_bad_code: {
    en: 'That login code is not valid or has expired. Open the app and try again.',
    kn: 'ಈ ಲಾಗಿನ್ ಕೋಡ್ ಸರಿಯಿಲ್ಲ ಅಥವಾ ಅವಧಿ ಮುಗಿದಿದೆ. ಆಪ್ ತೆರೆದು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
  },
  app_login_not_driver: {
    en: 'This number is not an approved driver. Call the office for help.',
    kn: 'ಈ ನಂಬರ್ ಅನುಮೋದಿತ ಚಾಲಕರದ್ದಲ್ಲ. ಸಹಾಯಕ್ಕಾಗಿ ಆಫೀಸ್‌ಗೆ ಕರೆ ಮಾಡಿ.',
  },

  // Driver signup
  ask_driver_name: { en: "What's your name?", kn: 'ನಿಮ್ಮ ಹೆಸರು ಏನು?' },
  ask_vehicle: { en: 'Your auto number? (e.g. KA-05-MB-1234)', kn: 'ನಿಮ್ಮ ಆಟೋ ನಂಬರ್? (ಉದಾ. KA-05-MB-1234)' },
  ask_base_location: {
    en: 'Where do you usually wait for trips?',
    kn: 'ನೀವು ಸಾಮಾನ್ಯವಾಗಿ ಪ್ರಯಾಣಿಕರಿಗಾಗಿ ಎಲ್ಲಿ ಕಾಯುತ್ತೀರಿ?',
  },
  ask_radius: { en: 'How far will you go for a trip?', kn: 'ಪ್ರಯಾಣಕ್ಕೆ ಎಷ್ಟು ದೂರ ಹೋಗಲು ತಯಾರಿದ್ದೀರಾ?' },
  radius_km: { en: '{n} km', kn: '{n} ಕಿ.ಮೀ' },
  kyc_front: { en: 'Send a photo of your Aadhaar (front).', kn: 'ನಿಮ್ಮ ಆಧಾರ್ ಫೋಟೋ ಕಳುಹಿಸಿ (ಮುಂಭಾಗ).' },
  kyc_back: { en: 'Now the back of your Aadhaar.', kn: 'ಈಗ ಆಧಾರ್‌ನ ಹಿಂಭಾಗ.' },
  kyc_license: { en: 'Now send your driving licence.', kn: 'ಈಗ ನಿಮ್ಮ ಡ್ರೈವಿಂಗ್ ಲೈಸೆನ್ಸ್ ಕಳುಹಿಸಿ.' },
  kyc_selfie: { en: 'Now send a selfie.', kn: 'ಈಗ ನಿಮ್ಮ ಭಾವಚಿತ್ರ/ಸೆಲ್ಫಿ ಕಳುಹಿಸಿ.' },
  kyc_received: { en: 'Received.', kn: 'ತಲುಪಿದೆ.' },
  kyc_submitted: {
    en: 'Documents sent for review. We will message you once verified.',
    kn: 'ದಾಖಲೆಗಳು ಪರಿಶೀಲನೆಗೆ ಕಳುಹಿಸಲಾಗಿದೆ. ಪರಿಶೀಲನೆಯಾದ ಮೇಲೆ ಸಂದೇಶ ಬರುತ್ತದೆ.',
  },
  pending_approval: {
    en: 'Your details are with us. Trips will start once you are verified.\n\nWe share leads among drivers near you, and riders pick based on your price, rating and how fast you reply - so quote promptly. We cannot promise every lead becomes a ride.',
    kn: 'ನಿಮ್ಮ ವಿವರಗಳು ನಮ್ಮಲ್ಲಿವೆ. ಪರಿಶೀಲನೆಯಾದ ಮೇಲೆ ಪ್ರಯಾಣಗಳು ಬರುತ್ತವೆ.\n\nನಿಮ್ಮ ಹತ್ತಿರದ ಚಾಲಕರ ನಡುವೆ ಲೀಡ್‌ಗಳನ್ನು ಹಂಚುತ್ತೇವೆ; ಪ್ರಯಾಣಿಕರು ನಿಮ್ಮ ಬೆಲೆ, ರೇಟಿಂಗ್ ಮತ್ತು ಎಷ್ಟು ಬೇಗ ಉತ್ತರಿಸುತ್ತೀರಿ ಎಂಬುದರ ಆಧಾರದ ಮೇಲೆ ಆಯ್ಕೆ ಮಾಡುತ್ತಾರೆ - ಆದ್ದರಿಂದ ಬೇಗ ಬೆಲೆ ಕಳುಹಿಸಿ. ಪ್ರತಿ ಲೀಡ್ ಪ್ರಯಾಣವಾಗುತ್ತದೆ ಎಂದು ಭರವಸೆ ನೀಡಲಾಗುವುದಿಲ್ಲ.',
  },
  kyc_need_image: { en: 'Please send a photo, or tap Skip.', kn: 'ದಯವಿಟ್ಟು ಫೋಟೋ ಕಳುಹಿಸಿ, ಅಥವಾ ಬಿಡಿ ಒತ್ತಿರಿ.' },
  kyc_upload_failed: {
    en: 'Sorry, that photo did not come through. Please send it again, or tap Skip.',
    kn: 'ಕ್ಷಮಿಸಿ, ಆ ಫೋಟೋ ಬಂದಿಲ್ಲ. ದಯವಿಟ್ಟು ಇನ್ನೊಮ್ಮೆ ಕಳುಹಿಸಿ, ಅಥವಾ ಬಿಡಿ ಒತ್ತಿರಿ.',
  },
  kyc_verified: {
    en: 'Your documents are verified. Trips will now start coming to you.\n\nJoining is free, and using it is free for now. We will tell you well before that changes — you will never be charged without warning. Reply HELP at any time.',
    kn: 'ನಿಮ್ಮ ದಾಖಲೆಗಳು ಪರಿಶೀಲನೆಯಾಗಿವೆ. ಈಗ ನಿಮಗೆ ಪ್ರಯಾಣಗಳು ಬರುತ್ತವೆ.\n\nಸೇರುವುದು ಉಚಿತ, ಸದ್ಯ ಬಳಸುವುದೂ ಉಚಿತ. ಬದಲಾವಣೆ ಬಗ್ಗೆ ನಾವು ಮೊದಲೇ ತಿಳಿಸುತ್ತೇವೆ — ಮುನ್ಸೂಚನೆ ಇಲ್ಲದೆ ಎಂದೂ ಶುಲ್ಕ ವಿಧಿಸುವುದಿಲ್ಲ. ಯಾವಾಗ ಬೇಕಾದರೂ HELP ಎಂದು ಕಳುಹಿಸಿ.',
  },
  kyc_rejected: {
    en: 'Your documents were not approved. Please contact the office.',
    kn: 'ನಿಮ್ಮ ದಾಖಲೆಗಳು ಅನುಮೋದನೆ ಆಗಿಲ್ಲ. ದಯವಿಟ್ಟು ಆಫೀಸ್‌ಗೆ ಕರೆ ಮಾಡಿ.',
  },
  // The driver just dropped a rider - not a new customer. Name the fare he is
  // owed (offline, rider -> driver) and stay short (UX-039).
  driver_trip_done: {
    en: '*Trip finished* - thanks!\n\nYou can take new trips.',
    kn: '*ಪ್ರಯಾಣ ಮುಗಿಯಿತು* - ಧನ್ಯವಾದ!\n\nನೀವು ಹೊಸ ಪ್ರಯಾಣ ತೆಗೆದುಕೊಳ್ಳಬಹುದು.',
  },
  collect_fare: {
    en: 'Collect {fare} from the rider.',
    kn: 'ಪ್ರಯಾಣಿಕರಿಂದ {fare} ಸಂಗ್ರಹಿಸಿ.',
  },
  post_complete: {
    en: 'Thanks for using VAuto! Just say Hi when you need another auto. Or say Language / ಭಾಷೆ to switch.',
    kn: 'ವಿಆಟೋ ಬಳಸಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದ! ಮತ್ತೆ ಆಟೋ ಬೇಕಾದಾಗ "ಹಾಯ್" ಅಥವಾ "Hi" ಎಂದು ಕಳುಹಿಸಿ. ಭಾಷೆ ಬದಲಾಯಿಸಲು "ಭಾಷೆ" ಎಂದು ಕಳುಹಿಸಿ.',
  },

  // Driver trips
  lead: {
    en: '*New trip*\n\n*From:* {from} - {near} from you\n*To:* {to}{distance}\n*When:* {when}',
    kn: '*ಹೊಸ ಪ್ರಯಾಣ*\n\n*ಎಲ್ಲಿಂದ?:* {from} - ನಿಮ್ಮಿಂದ {near} ದೂರ\n*ಎಲ್ಲಿಗೆ?:* {to}{distance}\n*ಯಾವಾಗ?* {when}',
  },
  // Appended to {to} only when the trip has a distance; a typed drop has no
  // coordinates, and an empty one rendered "(approximately )" with nothing in it.
  // Every number in the lead says what it measures: the pickup distance is
  // "from you", this one is the length of the ride (UX-052).
  lead_distance: { en: ' (About {distance} ride)', kn: ' (ಸುಮಾರು {distance} ಪ್ರಯಾಣ)' },
  area_suffix: { en: ' (area)', kn: ' (ಏರಿಯಾ)' },
  lead_when_now: { en: 'Now', kn: 'ಈಗ' },
  navigate: { en: 'Navigate', kn: 'ದಾರಿ ತೋರಿಸಿ' },
  navigate_pickup: {
    en: 'Tap to navigate to the pickup.',
    kn: 'ಪಿಕಪ್ ಲೊಕೇಶನ್ ಗೆ ದಾರಿ ತೋರಿಸಲು ಒತ್ತಿರಿ.',
  },
  navigate_drop: {
    en: 'Tap to navigate to the drop.',
    kn: 'ಡ್ರಾಪ್ ಲೊಕೇಶನ್ ಗೆ ದಾರಿ ತೋರಿಸಲು ಒತ್ತಿರಿ.',
  },
  driver_setup_by_office: {
    en: 'Welcome to VAuto!\n\nOur office will finish your setup and call you. Once approved, trip requests arrive here: tap *Quote*, or reply with your price, like 70.\n\nWe reach you in this chat.',
    kn: 'ವಿಆಟೋಗೆ ಸ್ವಾಗತ!\n\nನಮ್ಮ ಆಫೀಸ್ ನಿಮ್ಮ ಸೆಟಪ್ ಮುಗಿಸಿ ಕರೆ ಮಾಡುತ್ತದೆ. ಅನುಮೋದನೆಯ ನಂತರ ಪ್ರಯಾಣಗಳು ಇಲ್ಲಿಗೆ ಬರುತ್ತವೆ: *ಬೆಲೆ ಹೇಳಿ* ಒತ್ತಿ ಅಥವಾ 70 ಎಂಬಂತೆ ನಿಮ್ಮ ಬೆಲೆ ಉತ್ತರಿಸಿ.\n\nನಾವು ನಿಮಗೆ ಈ ಚಾಟ್‌ನಲ್ಲೇ ಉತ್ತರಿಸುತ್ತೇವೆ.',
  },

  quote_btn: { en: 'Quote', kn: 'ಬೆಲೆ ಹೇಳಿ' },
  // Names the button's effect (it asks for an amount) and the shortcut, so the
  // two paths do not read as two different things (UX-037).
  quote_hint: {
    en: 'Tap Quote and send your amount - or just reply with your price, like 70.',
    kn: '"ಬೆಲೆ ಹೇಳಿ" ಒತ್ತಿ ನಿಮ್ಮ ಮೊತ್ತ ಕಳುಹಿಸಿ - ಅಥವಾ ನಿಮ್ಮ ಬೆಲೆಯನ್ನೇ ಉತ್ತರಿಸಿ, ಉದಾ 70.',
  },
  quote_tap_button: {
    en: 'You have more than one trip waiting - tap Quote on the one you want.',
    kn: 'ಒಂದಕ್ಕಿಂತ ಹೆಚ್ಚು ಪ್ರಯಾಣ ಕಾಯುತ್ತಿವೆ - ಯಾವುದಕ್ಕೆ ಬೆಲೆ ಹೇಳಬೇಕೋ ಅದರ ಮೇಲೆ "ಬೆಲೆ ಹೇಳಿ" ಒತ್ತಿ.',
  },
  quote_invalid: { en: 'Just send the amount in rupees, like 70.', kn: 'ರೂಪಾಯಿಯಲ್ಲಿ ಮೊತ್ತ ಕಳುಹಿಸಿ, ಉದಾ 70.' },
  quote_sent: {
    en: 'Your quote of {amount} was sent to the rider. It stands until the rider picks or the request closes - you cannot change it. Keep quoting other trips meanwhile.',
    kn: 'ನಿಮ್ಮ {amount} ಬೆಲೆ ಪ್ರಯಾಣಿಕರಿಗೆ ಕಳುಹಿಸಲಾಗಿದೆ. ಪ್ರಯಾಣಿಕರು ಆರಿಸುವವರೆಗೂ ಅಥವಾ ಕಾಯುವಿಕೆ ಮುಗಿಯುವವರೆಗೂ ಇದು ಇರುತ್ತದೆ - ಇದನ್ನು ಬದಲಿಸಲಾಗದು. ಇದರ ಮಧ್ಯೆ ಇತರ ಪ್ರಯಾಣಗಳಿಗೆ ಬೆಲೆ ಹೇಳಬಹುದು.',
  },
  already_quoted: {
    en: 'You already quoted {amount} for this trip.',
    kn: 'ಈ ಪ್ರಯಾಣಕ್ಕೆ ನೀವು ಈಗಾಗಲೇ {amount} ಹೇಳಿದ್ದೀರಿ.',
  },
  trip_taken: { en: 'That trip was already taken.', kn: 'ಆ ಪ್ರಯಾಣ ಈಗಾಗಲೇ ಮುಗಿದಿದೆ.' },
  driver_taken: {
    en: 'That auto just took another ride.',
    kn: 'ಆ ಆಟೋ ಬೇರೆ ಪ್ರಯಾಣ ತೆಗೆದುಕೊಂಡಿತು.',
  },
  trip_expired: {
    en: 'That trip is no longer available - the rider stopped waiting.',
    kn: 'ಆ ಪ್ರಯಾಣ ಈಗ ಸಿಗುವುದಿಲ್ಲ - ಪ್ರಯಾಣಿಕರು ಕಾಯುವುದನ್ನು ನಿಲ್ಲಿಸಿದರು.',
  },
  quote_prompt: {
    en: 'How much will you charge? Reply with the amount in rupees, like 70.',
    kn: 'ಎಷ್ಟು ಬಾಡಿಗೆ ತೆಗೆದುಕೊಳ್ಳುತ್ತೀರಿ? ರೂಪಾಯಿಯಲ್ಲಿ ಮೊತ್ತ ಕಳುಹಿಸಿ, ಉದಾ 70.',
  },
  // The rider accepted *this* driver's quote - say so, or the amount reads as
  // a fare the system set (UX-060).
  you_got_trip: {
    en: '*You got the trip* - {rider} chose your {amount}\n\n*Call*\n{phone}\n\n*Pickup*\n{pickup}',
    kn: '*ಬಾಡಿಗೆ ಸಿಕ್ಕಿತು* - {rider} ನಿಮ್ಮ {amount} ಆರಿಸಿದ್ದಾರೆ\n\n*ಕರೆ*\n{phone}\n\n*ಪಿಕಪ್*\n{pickup}',
  },
  // A rider's name is optional (D-046): never leave a gap in the sentence.
  rider_generic: { en: 'your rider', kn: 'ನಿಮ್ಮ ಪ್ರಯಾಣಿಕ' },
  // An area-only or typed drop has no pin: the driver cannot navigate there.
  drop_unpinned_hint: {
    en: 'No exact drop point - call the rider to confirm the spot.',
    kn: 'ಡ್ರಾಪ್‌ನ ನಿಖರ ಸ್ಥಳ ಗೊತ್ತಿಲ್ಲ - ಪ್ರಯಾಣಿಕರಿಗೆ ಕರೆ ಮಾಡಿ ದೃಢಪಡಿಸಿ.',
  },
  other_quotes_withdrawn: {
    en: 'Your other quotes were withdrawn - you can only be on one ride at a time.',
    kn: 'ನಿಮ್ಮ ಇತರ ಬೆಲೆಗಳನ್ನು ಹಿಂಪಡೆಯಲಾಗಿದೆ - ಒಂದು ಸಮಯಕ್ಕೆ ಒಂದು ಪ್ರಯಾಣ ಮಾತ್ರ ಮಾಡಬಹುದು.',
  },
  start_btn: { en: 'I am on the way', kn: 'ಹೊರಟಿದ್ದೇನೆ' },
  start_hint: {
    en: 'Tap *I am on the way* when you start so the rider knows.',
    kn: 'ನೀವು ಹೊರಟಾಗ *ಹೊರಟಿದ್ದೇನೆ* ಒತ್ತಿ, ಪ್ರಯಾಣಿಕರಿಗೆ ತಿಳಿಯುತ್ತದೆ.',
  },
  ask_start: {
    en: 'Tap when you start towards the rider.',
    kn: 'ಹೊರಟಾಗ ಒತ್ತಿರಿ.',
  },
  ask_arrived: {
    en: 'Tap when you reach the pickup.',
    kn: 'ಪಿಕಪ್ ಸ್ಥಳ ತಲುಪಿದಾಗ ಒತ್ತಿರಿ.',
  },
  rider_en_route: {
    en: '*{name}* has started towards you.\nAuto *{vehicle}*',
    kn: '*{name}* ನಿಮ್ಮ ಕಡೆ ಹೊರಟಿದ್ದಾರೆ.\nಆಟೋ *{vehicle}*',
  },
  arrived_btn: { en: "I've arrived", kn: 'ನಾನು ಬಂದಿದ್ದೇನೆ' },
  // The rider was sent the code too, and the driver may be standing at the
  // pickup with an unresponsive rider - say both (UX-040).
  ask_otp: {
    en: 'Ask the rider for the 4-digit code and send it. We sent the code to the rider too.',
    kn: 'ಪ್ರಯಾಣಿಕರಿಂದ 4 ಅಂಕಿಯ ಕೋಡ್ ಕೇಳಿ ಕಳುಹಿಸಿ. ಕೋಡ್ ಅವರಿಗೂ ಕಳುಹಿಸಿದ್ದೇವೆ.',
  },
  ask_otp_call: {
    en: 'If the rider does not reply in 2 minutes, call:\n{phone}',
    kn: '2 ನಿಮಿಷಗಳಲ್ಲಿ ಉತ್ತರ ಬಾರದಿದ್ದರೆ ಕರೆ ಮಾಡಿ:\n{phone}',
  },
  otp_ok: { en: 'Trip started.', kn: 'ಪ್ರಯಾಣ ಆರಂಭವಾಗಿದೆ.' },
  drop_label: { en: 'Drop', kn: 'ಡ್ರಾಪ್' },
  otp_wrong: { en: 'Wrong code. Try again.', kn: 'ತಪ್ಪಾದ ಕೋಡ್. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.' },
  otp_blocked: {
    en: 'Too many wrong codes. Please call the office.',
    kn: 'ತುಂಬಾ ತಪ್ಪಾದ ಕೋಡ್‌ಗಳು. ದಯವಿಟ್ಟು ಕಚೇರಿಗೆ ಕರೆ ಮಾಡಿ.',
  },
  ask_done: { en: 'Send DONE when you drop the rider.', kn: 'ಪ್ರಯಾಣಿಕರನ್ನು ಬಿಟ್ಟ ಮೇಲೆ DONE ಕಳುಹಿಸಿ.' },
  rate_rider: { en: 'Rate {rider} - how was the trip?', kn: '{rider} ಗೆ ರೇಟಿಂಗ್ - ಪ್ರಯಾಣ ಹೇಗಿತ್ತು?' },
  cancel_reason_prompt: {
    en: 'Sorry about that. Why are you cancelling?',
    kn: 'ಕ್ಷಮಿಸಿ. ಏಕೆ ರದ್ದು ಮಾಡುತ್ತಿದ್ದೀರಿ?',
  },
  cancel_reason_prompt_rider: {
    en: 'Your trip is cancelled. If you want, tell us why - or ignore this message.',
    kn: 'ನಿಮ್ಮ ಪ್ರಯಾಣ ರದ್ದಾಗಿದೆ. ಬೇಕಿದ್ದರೆ ಕಾರಣ ತಿಳಿಸಿ - ಇಲ್ಲದಿದ್ದರೆ ಈ ಸಂದೇಶ ಬಿಡಿ.',
  },
  // WhatsApp caps a list section title at 24 chars and its open button at 20.
  cancel_reason_title: { en: 'Why?', kn: 'ಏಕೆ?' },
  trip_done: { en: 'Rider dropped', kn: 'ಪ್ರಯಾಣಿಕರನ್ನು ಬಿಟ್ಟೆ' },
  cancel_reason_typed_prompt: {
    en: 'Please type the reason in a few words.',
    kn: 'ದಯವಿಟ್ಟು ಕಾರಣವನ್ನು ಕೆಲವು ಪದಗಳಲ್ಲಿ ಬರೆಯಿರಿ.',
  },
  reason_other: { en: 'Other', kn: 'ಬೇರೆ ಕಾರಣ' },

  // Rider reasons
  reason_got_another_auto: { en: 'Got another auto', kn: 'ಬೇರೆ ಆಟೋ ಸಿಕ್ಕಿತು' },
  reason_changed_mind: { en: 'Changed my mind', kn: 'ಮನಸ್ಸು ಬದಲಾಯಿತು' },
  reason_long_wait: { en: 'Waiting too long', kn: 'ತುಂಬಾ ಹೊತ್ತಿನಿಂದ ಕಾಯುತ್ತಿದ್ದೇನೆ' },
  reason_mistake: { en: 'Booked by mistake', kn: 'ತಪ್ಪಾಗಿ ಬುಕ್ ಆಗಿದೆ' },

  // Driver reasons
  reason_unreachable: { en: 'Rider not answering', kn: 'ಪ್ರಯಾಣಿಕ ಉತ್ತರಿಸುತ್ತಿಲ್ಲ' },
  reason_too_far: { en: 'Too far', kn: 'ತುಂಬಾ ದೂರದಲ್ಲಿದೆ' },
  reason_vehicle_problem: { en: 'Vehicle problem', kn: 'ವಾಹನ ಸಮಸ್ಯೆ' },
  reason_not_available: { en: 'Not available now', kn: 'ಈಗ ಬರಲಾಗದು' },

  rider_cancelled: {
    en: 'The rider cancelled this trip.',
    kn: 'ಪ್ರಯಾಣಿಕರು ಈ ಪ್ರಯಾಣ ರದ್ದು ಮಾಡಿದ್ದಾರೆ.',
  },
  driver_cancelled: { en: 'Trip cancelled. Cancelling too often affects your trips.', kn: 'ಪ್ರಯಾಣ ರದ್ದಾಗಿದೆ. ಆಗಾಗ ರದ್ದು ಮಾಡುವುದು ನಿಮ್ಮ ಪ್ರಯಾಣಗಳ ಮೇಲೆ ಪರಿಣಾಮ ಬೀರುತ್ತದೆ.' },
  driver_dropped_out: {
    en: 'The auto cancelled. We are finding another one for you.',
    kn: 'ಆಟೋ ರದ್ದಾಯಿತು. ನಿಮಗೆ ಇನ್ನೊಂದು ಹುಡುಕುತ್ತಿದ್ದೇವೆ.',
  },
  update_base: { en: 'Update where you wait to this location?', kn: 'ನೀವು ಕಾಯುವ ಸ್ಥಳವನ್ನು ಇಲ್ಲಿಗೆ ಬದಲಿಸುವುದೇ?' },
  base_updated: { en: 'Location updated.', kn: 'ಲೊಕೇಶನ್ ಬದಲಾಗಿದೆ.' },
  driver_help: {
    en: 'Reply with a number to quote. Send your location to update where you wait. Send "help" to call us.',
    kn: 'ಬೆಲೆ ಹೇಳಲು ಸಂಖ್ಯೆ ಕಳುಹಿಸಿ. ಕಾಯುವ ಸ್ಥಳ ಬದಲಿಸಲು ಲೊಕೇಶನ್ ಕಳುಹಿಸಿ. ನಮಗೆ ಕರೆ ಮಾಡಲು "ಸಹಾಯ" ಅಥವಾ "help" ಎಂದು ಕಳುಹಿಸಿ.',
  },
  /**
   * Menu bodies for a driver at rest. Distinct from `driver_help`, which is the
   * catch-all: that one leads with "reply with a number to quote", which is
   * unactionable when no trip is open.
   */
  driver_menu_none: {
    en: 'Namaskara! You are all set. No trips right now - we will message you the moment one comes up near you.',
    kn: 'ನಮಸ್ಕಾರ! ನೀವು ಸಿದ್ಧರಿದ್ದೀರಿ. ಈಗ ಯಾವುದೇ ಪ್ರಯಾಣ ಇಲ್ಲ - ನಿಮ್ಮ ಹತ್ತಿರ ಪ್ರಯಾಣ ಬಂದಾಗ ಇಲ್ಲಿ ಸಂದೇಶ ಕಳುಹಿಸುತ್ತೇವೆ.',
  },
  driver_menu_open: {
    en: 'You have {n} trip(s) open right now.',
    kn: 'ಈಗ {n} ಪ್ರಯಾಣ ಕಾಯುತ್ತಿದೆ.',
  },
};

export function t(key: string, lang: Lang, vars: Record<string, string | number> = {}): string {
  const entry = T[key] ?? T.greet ?? { en: key, kn: key };
  let s = lang === 'kannada' ? entry.kn : entry.en;
  for (const [k, v] of Object.entries(vars)) {
    s = s.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
  }
  return s;
}

export function langOf(value: string | null | undefined): Lang {
  return value === 'english' ? 'english' : 'kannada';
}

/**
 * The "call us" tail of a message. Empty when no helpline is configured, so a
 * message never renders "call: -".
 */
export function callSuffix(lang: Lang, phone: string | null | undefined): string {
  if (!phone) return '';
  return lang === 'kannada' ? ` ನಮಗೆ ಕರೆ ಮಾಡಿ: ${phone}.` : ` Call us: ${phone}.`;
}
