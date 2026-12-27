const ROLES = ['student', 'teacher', 'admin']
const labels = { en: ['Student', 'Teacher', 'Administrator'], hi: ['विद्यार्थी', 'शिक्षक', 'प्रशासक'], kn: ['ವಿದ್ಯಾರ್ಥಿ', 'ಶಿಕ್ಷಕ', 'ನಿರ್ವಾಹಕ'] }
export const roleName = (role, lang) => labels[lang]?.[ROLES.indexOf(role)] ?? role
const COPY = {
  en: { title: 'Welcome to Drishti', subtitle: 'Sign in to your learning or teaching workspace.', username: 'Username', denied: 'Your account does not have access to this workspace.', signIn: 'Sign in', signOut: 'Sign out' },
  hi: { title: 'दृष्टि में आपका स्वागत है', subtitle: 'अपने विद्यार्थी या शिक्षक खाते में साइन इन करें।', username: 'उपयोगकर्ता नाम', denied: 'इस कार्यक्षेत्र के लिए अनुमति नहीं है।', signIn: 'साइन इन', signOut: 'साइन आउट' },
  kn: { title: 'ದೃಷ್ಟಿಗೆ ಸ್ವಾಗತ', subtitle: 'ನಿಮ್ಮ ವಿದ್ಯಾರ್ಥಿ ಅಥವಾ ಶಿಕ್ಷಕರ ಖಾತೆಗೆ ಸೈನ್ ಇನ್ ಮಾಡಿ.', username: 'ಬಳಕೆದಾರ ಹೆಸರು', denied: 'ಈ ಕಾರ್ಯಕ್ಷೇತ್ರಕ್ಕೆ ಅನುಮತಿ ಇಲ್ಲ.', signIn: 'ಸೈನ್ ಇನ್', signOut: 'ಸೈನ್ ಔಟ್' },
}
export const accountCopy = (lang) => COPY[lang] || COPY.en

