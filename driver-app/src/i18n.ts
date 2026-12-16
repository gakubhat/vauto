export type Lang = 'en' | 'kn';

// Kannada first: most drivers read Kannada, not English. A missing key is a
// type error, so a new string cannot ship half-translated.
const T = {
  appName: { en: 'VAuto Driver', kn: 'VAuto ಚಾಲಕ' },
  featureJobs: { en: 'See nearby jobs on a map', kn: 'ಹತ್ತಿರದ ಕೆಲಸಗಳನ್ನು ನಕ್ಷೆಯಲ್ಲಿ ನೋಡಿ' },
  featureSpot: {
    en: 'Update your waiting spot in one tap',
    kn: 'ಒಂದೇ ಒತ್ತಿಗೆಯಲ್ಲಿ ಕಾಯುವ ಸ್ಥಳ ಬದಲಿಸಿ',
  },
  featureWhatsapp: {
    en: 'Sign in with the WhatsApp number you already use',
    kn: 'ನೀವು ಬಳಸುವ ವಾಟ್ಸಾಪ್ ನಂಬರ್‌ನಿಂದಲೇ ಒಳಗೆ ಬನ್ನಿ',
  },
  signIn: { en: 'Sign in with WhatsApp', kn: 'ವಾಟ್ಸಾಪ್ ಮೂಲಕ ಒಳಗೆ ಬನ್ನಿ' },
  starting: { en: 'Opening…', kn: 'ತೆರೆಯುತ್ತಿದೆ…' },
  serverFailed: {
    en: 'Could not reach the office server. Check your internet and try again.',
    kn: 'ಕಛೇರಿ ಸರ್ವರ್ ತಲುಪಲಾಗಲಿಲ್ಲ. ಇಂಟರ್ನೆಟ್ ಪರೀಕ್ಷಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
  },
  retry: { en: 'Try again', kn: 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ' },
  openSimulator: { en: 'Open the simulator', kn: 'ಸಿಮ್ಯುಲೇಟರ್ ತೆರೆಯಿರಿ' },
  install: { en: 'Install app', kn: 'ಆಪ್ ಸ್ಥಾಪಿಸಿ' },
  installHint: {
    en: 'Open it like an app, straight from your home screen.',
    kn: 'ಹೋಮ್ ಸ್ಕ್ರೀನ್‌ನಿಂದಲೇ ಆಪ್‌ನಂತೆ ತೆರೆಯಿರಿ.',
  },
  cancel: { en: 'Cancel', kn: 'ರದ್ದುಮಾಡಿ' },
  codeHint: {
    en: 'Send this message on WhatsApp from this phone:',
    kn: 'ಈ ಸಂದೇಶವನ್ನು ಈ ಫೋನ್‌ನ ವಾಟ್ಸಾಪ್‌ನಿಂದ ಕಳುಹಿಸಿ:',
  },
  sendOnWhatsApp: { en: 'Open WhatsApp', kn: 'ವಾಟ್ಸಾಪ್ ತೆರೆಯಿರಿ' },
  waiting: { en: 'Waiting for your message…', kn: 'ನಿಮ್ಮ ಸಂದೇಶಕ್ಕಾಗಿ ಕಾಯುತ್ತಿದೆ…' },
  expired: {
    en: 'This login expired. Start again.',
    kn: 'ಈ ಲಾಗಿನ್ ಅವಧಿ ಮುಗಿದಿದೆ. ಮತ್ತೆ ಪ್ರಾರಂಭಿಸಿ.',
  },
  loading: { en: 'Loading…', kn: 'ಲೋಡ್ ಆಗುತ್ತಿದೆ…' },
  jobs: { en: 'Jobs', kn: 'ಕೆಲಸಗಳು' },
  map: { en: 'Map', kn: 'ನಕ್ಷೆ' },
  account: { en: 'Account', kn: 'ಖಾತೆ' },
  noJobs: {
    en: 'No open jobs right now. We message you on WhatsApp when a rider nearby needs an auto.',
    kn: 'ಈಗ ಯಾವುದೇ ಕೆಲಸ ಇಲ್ಲ. ಹತ್ತಿರದ ಪ್ರಯಾಣಿಕರು ಆಟೋ ಬೇಕೆಂದಾಗ ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ತಿಳಿಸುತ್ತೇವೆ.',
  },
  kmAway: { en: '{n} km away', kn: '{n} ಕಿ.ಮೀ ದೂರ' },
  pickup: { en: 'Pickup', kn: 'ಪಿಕಪ್' },
  drop: { en: 'Drop', kn: 'ಡ್ರಾಪ್' },
  town: { en: 'Town', kn: 'ಪಟ್ಟಣ' },
  timeLeft: { en: '{n} min left to quote', kn: 'ಬೆಲೆ ಹೇಳಲು {n} ನಿಮಿಷ ಉಳಿದಿದೆ' },
  yourQuote: { en: 'Your quote', kn: 'ನಿಮ್ಮ ಬೆಲೆ' },
  continueWhatsApp: { en: 'Quote on WhatsApp', kn: 'ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ಬೆಲೆ ಹೇಳಿ' },
  back: { en: 'Back', kn: 'ಹಿಂದೆ' },
  language: { en: 'Language', kn: 'ಭಾಷೆ' },
  yourSpot: { en: 'Your waiting spot', kn: 'ನಿಮ್ಮ ಕಾಯುವ ಸ್ಥಳ' },
  changeSpot: { en: 'Change waiting spot', kn: 'ಕಾಯುವ ಸ್ಥಳ ಬದಲಿಸಿ' },
  pickSpot: {
    en: 'Where do you wait? Pick a place - the office sets your pickup radius.',
    kn: 'ನೀವು ಎಲ್ಲಿ ಕಾಯುತ್ತೀರಿ? ಸ್ಥಳ ಆರಿಸಿ - ನಿಮ್ಮ ಸುತ್ತಳತೆಯನ್ನು ಕಛೇರಿ ನಿಗದಿಪಡಿಸುತ್ತದೆ.',
  },
  currentSpot: { en: 'Now waiting at', kn: 'ಈಗ ಇಲ್ಲಿ ಕಾಯುತ್ತಿದ್ದೀರಿ' },
  noSpotSet: { en: 'No waiting spot set yet', kn: 'ಇನ್ನೂ ಕಾಯುವ ಸ್ಥಳ ನಿಗದಿಯಾಗಿಲ್ಲ' },
  townLevel: { en: 'Town level', kn: 'ಪಟ್ಟಣ ಮಟ್ಟ' },
  spotSaved: { en: 'Waiting spot updated.', kn: 'ಕಾಯುವ ಸ್ಥಳ ಬದಲಾಯಿತು.' },
  noPlacesHere: {
    en: 'No places here yet. The office is still setting up your town.',
    kn: 'ಇಲ್ಲಿ ಇನ್ನೂ ಸ್ಥಳಗಳಿಲ್ಲ. ಕಛೇರಿ ನಿಮ್ಮ ಪಟ್ಟಣವನ್ನು ಸಿದ್ಧಗೊಳಿಸುತ್ತಿದೆ.',
  },
  trips: { en: 'trips', kn: 'ಪ್ರಯಾಣ' },
  tripsDone: { en: 'Trips done', kn: 'ಪೂರ್ಣಗೊಂಡ ಪ್ರಯಾಣ' },
  earned: { en: 'Earned', kn: 'ಗಳಿಸಿದ್ದು' },
  rating: { en: 'Rating', kn: 'ರೇಟಿಂಗ್' },
  noRatingYet: { en: 'No rating yet', kn: 'ಇನ್ನೂ ರೇಟಿಂಗ್ ಇಲ್ಲ' },
  thisWeek: { en: 'This week', kn: 'ಈ ವಾರ' },
  thisMonth: { en: 'This month', kn: 'ಈ ತಿಂಗಳು' },
  activeUntil: { en: 'Subscription active until {date}', kn: 'ಚಂದಾದಾರಿಕೆ {date} ವರೆಗೆ ಚಾಲ್ತಿಯಲ್ಲಿದೆ' },
  lapsed: { en: 'Subscription lapsed - pay at the office', kn: 'ಚಂದಾದಾರಿಕೆ ಮುಗಿದಿದೆ - ಕಛೇರಿಯಲ್ಲಿ ಪಾವತಿಸಿ' },
  callHelpline: { en: 'Call the office', kn: 'ಕಛೇರಿಗೆ ಕರೆ ಮಾಡಿ' },
  welcome: { en: 'Welcome', kn: 'ಸ್ವಾಗತ' },
  logout: { en: 'Log out', kn: 'ಲಾಗ್ ಔಟ್' },
  jobsSoon: {
    en: 'Nearby jobs and waiting-spot updates are coming here.',
    kn: 'ಹತ್ತಿರದ ಕೆಲಸಗಳು ಮತ್ತು ಕಾಯುವ ಸ್ಥಳ ಬದಲಾವಣೆ ಇಲ್ಲಿ ಬರುತ್ತವೆ.',
  },
  notApproved: {
    en: 'Your account is not approved yet. Call the office.',
    kn: 'ನಿಮ್ಮ ಖಾತೆ ಇನ್ನೂ ಅನುಮೋದನೆಯಾಗಿಲ್ಲ. ಕಛೇರಿಗೆ ಕರೆ ಮಾಡಿ.',
  },
} as const;

export type StringKey = keyof typeof T;

export function t(key: StringKey, lang: Lang): string {
  return T[key][lang];
}

/** No language is known before sign-in, so the browser's language decides. */
export function detectLang(): Lang {
  return navigator.language.toLowerCase().startsWith('kn') ? 'kn' : 'en';
}
