export const ROLES = ['student', 'teacher', 'admin']
const labels = { en: ['Student', 'Teacher', 'Administrator'], hi: ['विद्यार्थी', 'शिक्षक', 'प्रशासक'], kn: ['ವಿದ್ಯಾರ್ಥಿ', 'ಶಿಕ್ಷಕ', 'ನಿರ್ವಾಹಕ'] }
export const roleName = (role, lang) => labels[lang]?.[ROLES.indexOf(role)] ?? role
const COPY = {
  en: { title: 'Welcome to Drishti', subtitle: 'Sign in to your learning or teaching workspace.', username: 'Username', accounts: 'Manage accounts', create: 'Create account', role: 'Role', password: 'Password (at least 12 characters)', active: 'Active', managed: 'Managed by server configuration', save: 'Save changes', reset: 'New password (optional)', denied: 'Your account does not have access to this workspace.', created: 'Account created.', updated: 'Account updated. Previous sessions revoked.', signIn: 'Sign in', signOut: 'Sign out' },
  hi: { title: 'दृष्टि में आपका स्वागत है', subtitle: 'अपने विद्यार्थी या शिक्षक खाते में साइन इन करें।', username: 'उपयोगकर्ता नाम', accounts: 'खाते प्रबंधित करें', create: 'खाता बनाएँ', role: 'भूमिका', password: 'पासवर्ड (कम से कम 12 अक्षर)', active: 'सक्रिय', managed: 'सर्वर द्वारा प्रबंधित', save: 'बदलाव सहेजें', reset: 'नया पासवर्ड (वैकल्पिक)', denied: 'इस कार्यक्षेत्र के लिए अनुमति नहीं है।', created: 'खाता बनाया गया।', updated: 'खाता अपडेट हुआ। पुराने सत्र रद्द हुए।', signIn: 'साइन इन', signOut: 'साइन आउट' },
  kn: { title: 'ದೃಷ್ಟಿಗೆ ಸ್ವಾಗತ', subtitle: 'ನಿಮ್ಮ ವಿದ್ಯಾರ್ಥಿ ಅಥವಾ ಶಿಕ್ಷಕರ ಖಾತೆಗೆ ಸೈನ್ ಇನ್ ಮಾಡಿ.', username: 'ಬಳಕೆದಾರ ಹೆಸರು', accounts: 'ಖಾತೆಗಳನ್ನು ನಿರ್ವಹಿಸಿ', create: 'ಖಾತೆ ರಚಿಸಿ', role: 'ಪಾತ್ರ', password: 'ಪಾಸ್‌ವರ್ಡ್ (ಕನಿಷ್ಠ 12 ಅಕ್ಷರಗಳು)', active: 'ಸಕ್ರಿಯ', managed: 'ಸರ್ವರ್ ನಿರ್ವಹಿಸುತ್ತದೆ', save: 'ಬದಲಾವಣೆ ಉಳಿಸಿ', reset: 'ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ (ಐಚ್ಛಿಕ)', denied: 'ಈ ಕಾರ್ಯಕ್ಷೇತ್ರಕ್ಕೆ ಅನುಮತಿ ಇಲ್ಲ.', created: 'ಖಾತೆ ರಚಿಸಲಾಗಿದೆ.', updated: 'ಖಾತೆ ನವೀಕರಿಸಲಾಗಿದೆ. ಹಿಂದಿನ ಸೆಷನ್‌ಗಳನ್ನು ರದ್ದುಪಡಿಸಲಾಗಿದೆ.', signIn: 'ಸೈನ್ ಇನ್', signOut: 'ಸೈನ್ ಔಟ್' },
}
export const accountCopy = (lang) => COPY[lang] || COPY.en

