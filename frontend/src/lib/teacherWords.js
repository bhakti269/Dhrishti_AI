// Everything the teacher's pages say, in English and Hindi.
// (The student page's words are in words.js.)

export const TEACHER = {
  en: {
    language: 'भाषा: हिन्दी',
    navLabel: 'Pages',
    navStudent: 'Student',
    navTeacher: 'Teacher',
    heading: 'Drishti AI: teacher',
    tagline: 'Upload a graph, check what the AI read, and lock it for your students.',
    loading: 'Loading…',
    status: {
      NEEDS_REVIEW: 'Needs review',
      LOCKED: 'Locked: students can hear it',
      EXTRACTION_FAILED: 'Could not be read',
    },
    untitled: 'Untitled graph',

    // Upload and list
    startBackend: ['Start it from the', 'folder with', ', then reload this page.'],
    toResults: 'Pilot results: times, hints and marking →',
    yourGraphs: 'Your graphs',
    noGraphs: 'No graphs yet. Upload a photo above.',
    colGraph: 'Graph',
    colStatus: 'Status',
    colUploaded: 'Uploaded',
    uploadTitle: 'Upload a graph',
    photoLabel: 'Photo or scan of the graph (JPEG, PNG or WEBP, up to 10 MB)',
    questionLabel: 'Question for your students',
    questionExample: 'When did the bus stop, and how do you know?',
    offlineReader: 'the offline sample reader (no API key)',
    readBy: (reader) => `Read by ${reader}. Upload textbook graphs only, never anything about students.`,
    uploadButton: 'Upload and read',
    uploadBusy: 'Reading the graph… (up to 30 seconds)',
    chooseFirst: 'Choose a photo of the graph first.',

    // Review
    allGraphs: '← All graphs',
    review: 'Review:',
    readByOn: (reader, when) => `Read by ${reader}. Uploaded ${when}.`,
    couldNotRead: 'The AI could not read this image:',
    tryAgainHelp: 'This often happens when Gemini is busy. Try again in a minute, or type the table in by hand.',
    readAgain: 'Try reading again',
    readingGraph: 'Reading the graph…',
    readAgainDone: 'Read again. Please check the table.',
    photoAlt: 'The uploaded graph, after straightening and contrast clean-up',
    photoCaption: 'Compare every reading with this photo.',
    tableLegend: 'The graph table',
    pleaseCheck: 'Please check',
    titleAndQuestion: 'Title and question',
    titleEn: 'Title (English)',
    titleHi: 'Title (Hindi)',
    questionEn: 'Question (English)',
    questionHi: 'Question (Hindi)',
    hindiHelp: 'Leave Hindi empty to use English for now.',
    axes: 'Axes',
    xAxis: 'Across (x axis)',
    yAxis: 'Up (y axis)',
    label: 'Label',
    labelHi: 'Label (Hindi)',
    unit: 'Unit',
    from: 'From',
    to: 'To',
    step: 'Step',
    readings: 'Readings',
    noUnit: 'no unit',
    check: 'Check',
    remove: 'Remove',
    readingInput: (n, axis) => `Reading ${n}, ${axis}`,
    removeReading: (n) => `Remove reading ${n}`,
    use: (value) => `Use ${value}`,
    addReading: 'Add reading',
    checksOld: 'Checks above are from the last save. Save to check again.',
    previewTitle: 'What students will get',
    previewLabel: 'Preview of the graph students will hear',
    previewMissing: 'The preview appears when every value is a number and time always goes forward.',
    listen: 'Listen',
    stop: 'Stop',
    locked: 'Locked',
    saveAndLock: 'Save and lock',
    lockedHelp: (when) =>
      `Locked ${when}. Students can hear this graph. To change it, unlock it first: students lose it until you lock it again.`,
    unlock: 'Unlock to make changes',
    unlockDone: 'Unlocked. Students no longer get this graph.',
    save: 'Save changes',
    saveDone: 'Saved and checked again.',
    beforeLock: 'Before you can lock',
    noTable: 'There is no table yet. Type the readings in and save.',
    noQuestion: 'Add the question for your students and save.',
    unsaved: 'You have unsaved changes. Save them first.',
    confirm: 'I compared every reading, both axes and the units with the photo.',
    lock: 'Lock for students',
    lockDone: 'Locked. Students can now hear this graph.',

    // Pilot results
    backToGraphs: '← Back to your graphs',
    resultsTitle: 'Pilot results',
    attemptsTitle: (n) => `Attempts (${n})`,
    attemptsHelp:
      "Mark each final answer yourself. The AI's verdict is only a suggestion. Learners appear by code, never by name. Attempts are deleted automatically after 90 days.",
    download: 'Download all as a spreadsheet (CSV)',
    noAttempts: 'No attempts yet. Start a pilot session on the student page (open “Pilot session”).',
    measures: 'Measures',
    finalTask: 'Final task (coaching off):',
    finalTaskMet: (met, all) =>
      `${met} of ${all} marked learners named the stop and justified it with two readings.`,
    target: 'Target:',
    comparison: 'Comparison of the two conditions (from your marks)',
    rowTable: 'Spoken table (baseline)',
    rowDrishti: 'Drishti AI, coaching on',
    colCondition: 'Condition',
    colAttempts: 'Attempts',
    colFinished: 'Finished',
    colCorrect: 'Correct of marked',
    colTime: 'Median time',
    colHints: 'Hints (mean)',
    ofMarked: (correct, marked) => `${correct} of ${marked}`,
    correctMeans: '“Correct” means both marks are Yes: the right part of the graph, and two readings as evidence.',
    condition: { drishti: 'Drishti AI', table: 'Spoken table' },
    coachingOn: 'coaching on',
    coachingOff: 'coaching off (final task)',
    langName: { en: 'English', hi: 'Hindi' },
    started: (when) => `started ${when}`,
    time: 'Time',
    notFinished: 'Not finished',
    hints: 'Hints',
    answersSent: 'Answers sent',
    controlsUsed: 'Controls used',
    aiSuggests: 'AI suggests',
    aiVerdict: { correct: 'correct', partly: 'partly right', not_yet: 'not yet' },
    finalAnswer: 'Final answer:',
    empty: '(empty)',
    markRight: 'Named the right part of the graph?',
    markTwo: 'Justified it with two readings?',
    notMarked: 'Not marked',
    yes: 'Yes',
    no: 'No',
    note: 'Note (for example, which sound or instruction confused the learner)',
    saveMarks: 'Save marks',
    saving: 'Saving…',
    savedMarks: 'Saved.',
    showEvents: 'Show what happened',
    hideEvents: 'Hide what happened',
    deleteAttempt: 'Delete attempt',
    deleteSure: 'Really delete this attempt?',
    nothingLogged: 'Nothing logged yet.',
    studyEnds: 'When the study ends',
    deleteAllHelp: 'Delete every attempt and everything logged with it. This cannot be undone.',
    deleteAllConfirm: 'I have downloaded what I need. Delete all pilot data.',
    deleteAll: 'Delete all pilot data',
    deletedAll: (n) => `Deleted ${n} attempts.`,

    // What a learner did, in the pilot log
    minutesSeconds: (m, s) => `${m} min ${s} s`,
    seconds: (s) => `${s} s`,
    events: {
      info: 'Graph information',
      play: 'Play',
      pause: 'Pause',
      step: 'Step to reading',
      mark_start: 'Mark section start',
      mark_end: 'Mark section end',
      replay: 'Replay section',
      speed: 'Speed',
      lang: 'Language',
      voice: 'App voice',
      contrast: 'Steady version',
      listen: 'Voice typing',
      answer: 'Answer',
      question: 'Asked the assistant',
      hint: 'Asked for a hint',
      tutor: 'Assistant',
      final: 'Final answer',
    },
    eventDetails: {},
    assistantSaid: (level, verdict, reply) =>
      `Assistant (hints used ${level}${verdict ? `, AI: ${verdict}` : ''}): ${reply}`,
    assistantReply: 'Assistant reply',
  },

  hi: {
    language: 'Language: English',
    navLabel: 'पेज',
    navStudent: 'विद्यार्थी',
    navTeacher: 'शिक्षक',
    heading: 'दृष्टि AI: शिक्षक',
    tagline: 'ग्राफ़ अपलोड करें, AI ने जो पढ़ा उसे जाँचें, और अपने विद्यार्थियों के लिए लॉक करें।',
    loading: 'लोड हो रहा है…',
    status: {
      NEEDS_REVIEW: 'जाँच बाकी है',
      LOCKED: 'लॉक है: विद्यार्थी सुन सकते हैं',
      EXTRACTION_FAILED: 'पढ़ा नहीं जा सका',
    },
    untitled: 'बिना शीर्षक का ग्राफ़',

    startBackend: ['इसे', 'फ़ोल्डर से इस कमांड से शुरू करें:', '। फिर यह पेज दोबारा लोड करें।'],
    toResults: 'पायलट के नतीजे: समय, संकेत और अंकन →',
    yourGraphs: 'आपके ग्राफ़',
    noGraphs: 'अभी कोई ग्राफ़ नहीं है। ऊपर एक फ़ोटो अपलोड करें।',
    colGraph: 'ग्राफ़',
    colStatus: 'स्थिति',
    colUploaded: 'अपलोड का समय',
    uploadTitle: 'ग्राफ़ अपलोड करें',
    photoLabel: 'ग्राफ़ की फ़ोटो या स्कैन (JPEG, PNG या WEBP, 10 MB तक)',
    questionLabel: 'विद्यार्थियों के लिए प्रश्न',
    questionExample: 'बस कब रुकी, और आपको कैसे पता चला?',
    offlineReader: 'ऑफ़लाइन नमूना रीडर (API key नहीं है)',
    readBy: (reader) =>
      `पढ़ने वाला: ${reader}। केवल पाठ्यपुस्तक के ग्राफ़ अपलोड करें, विद्यार्थियों की कोई जानकारी कभी नहीं।`,
    uploadButton: 'अपलोड करें और पढ़ें',
    uploadBusy: 'ग्राफ़ पढ़ा जा रहा है… (30 सेकंड तक)',
    chooseFirst: 'पहले ग्राफ़ की फ़ोटो चुनें।',

    allGraphs: '← सभी ग्राफ़',
    review: 'जाँच:',
    readByOn: (reader, when) => `पढ़ने वाला: ${reader}। अपलोड: ${when}।`,
    couldNotRead: 'AI यह चित्र नहीं पढ़ सका:',
    tryAgainHelp: 'ऐसा अक्सर तब होता है जब Gemini व्यस्त हो। एक मिनट बाद फिर कोशिश करें, या तालिका हाथ से लिखें।',
    readAgain: 'फिर से पढ़ने की कोशिश करें',
    readingGraph: 'ग्राफ़ पढ़ा जा रहा है…',
    readAgainDone: 'फिर से पढ़ लिया गया। कृपया तालिका जाँचें।',
    photoAlt: 'अपलोड किया गया ग्राफ़, सीधा और साफ़ करने के बाद',
    photoCaption: 'हर रीडिंग को इस फ़ोटो से मिलाएँ।',
    tableLegend: 'ग्राफ़ की तालिका',
    pleaseCheck: 'कृपया जाँचें',
    titleAndQuestion: 'शीर्षक और प्रश्न',
    titleEn: 'शीर्षक (अंग्रेज़ी)',
    titleHi: 'शीर्षक (हिन्दी)',
    questionEn: 'प्रश्न (अंग्रेज़ी)',
    questionHi: 'प्रश्न (हिन्दी)',
    hindiHelp: 'हिन्दी खाली छोड़ने पर अभी अंग्रेज़ी दिखेगी।',
    axes: 'अक्ष',
    xAxis: 'आड़ी अक्ष (x)',
    yAxis: 'खड़ी अक्ष (y)',
    label: 'नाम (अंग्रेज़ी)',
    labelHi: 'नाम (हिन्दी)',
    unit: 'इकाई',
    from: 'से',
    to: 'तक',
    step: 'अंतराल',
    readings: 'रीडिंग',
    noUnit: 'इकाई नहीं',
    check: 'जाँच',
    remove: 'हटाएँ',
    readingInput: (n, axis) => `रीडिंग ${n}, ${axis}`,
    removeReading: (n) => `रीडिंग ${n} हटाएँ`,
    use: (value) => `${value} रखें`,
    addReading: 'रीडिंग जोड़ें',
    checksOld: 'ऊपर की जाँच पिछली बार सहेजने के समय की है। फिर से जाँचने के लिए सहेजें।',
    previewTitle: 'विद्यार्थियों को क्या मिलेगा',
    previewLabel: 'विद्यार्थी जो ग्राफ़ सुनेंगे उसकी झलक',
    previewMissing: 'झलक तब दिखेगी जब हर मान एक संख्या हो और समय हमेशा आगे बढ़े।',
    listen: 'सुनें',
    stop: 'रोकें',
    locked: 'लॉक है',
    saveAndLock: 'सहेजें और लॉक करें',
    lockedHelp: (when) =>
      `लॉक किया गया: ${when}। विद्यार्थी यह ग्राफ़ सुन सकते हैं। बदलने के लिए पहले इसे अनलॉक करें: दोबारा लॉक करने तक यह विद्यार्थियों को नहीं मिलेगा।`,
    unlock: 'बदलाव के लिए अनलॉक करें',
    unlockDone: 'अनलॉक हो गया। अब यह ग्राफ़ विद्यार्थियों को नहीं मिलेगा।',
    save: 'बदलाव सहेजें',
    saveDone: 'सहेज लिया गया और फिर से जाँच हो गई।',
    beforeLock: 'लॉक करने से पहले',
    noTable: 'अभी कोई तालिका नहीं है। रीडिंग लिखें और सहेजें।',
    noQuestion: 'विद्यार्थियों के लिए प्रश्न लिखें और सहेजें।',
    unsaved: 'कुछ बदलाव सहेजे नहीं गए हैं। पहले उन्हें सहेजें।',
    confirm: 'मैंने हर रीडिंग, दोनों अक्ष और इकाइयाँ फ़ोटो से मिला ली हैं।',
    lock: 'विद्यार्थियों के लिए लॉक करें',
    lockDone: 'लॉक हो गया। अब विद्यार्थी यह ग्राफ़ सुन सकते हैं।',

    backToGraphs: '← आपके ग्राफ़ पर वापस',
    resultsTitle: 'पायलट के नतीजे',
    attemptsTitle: (n) => `प्रयास (${n})`,
    attemptsHelp:
      'हर अंतिम उत्तर को खुद जाँचकर अंकित करें। AI का निर्णय केवल एक सुझाव है। शिक्षार्थी कोड से दिखते हैं, नाम से कभी नहीं। प्रयास 90 दिन बाद अपने आप हटा दिए जाते हैं।',
    download: 'सब कुछ स्प्रेडशीट (CSV) में डाउनलोड करें',
    noAttempts: 'अभी कोई प्रयास नहीं है। विद्यार्थी पेज पर पायलट सत्र शुरू करें (“पायलट सत्र” खोलें)।',
    measures: 'माप',
    finalTask: 'अंतिम कार्य (कोचिंग बंद):',
    finalTaskMet: (met, all) =>
      `अंकित किए गए ${all} शिक्षार्थियों में से ${met} ने रुकने का समय बताया और दो रीडिंग से उसे सही ठहराया।`,
    target: 'लक्ष्य:',
    comparison: 'दोनों स्थितियों की तुलना (आपके अंकन से)',
    rowTable: 'बोली गई तालिका (आधार)',
    rowDrishti: 'दृष्टि AI, कोचिंग चालू',
    colCondition: 'स्थिति',
    colAttempts: 'प्रयास',
    colFinished: 'पूरे हुए',
    colCorrect: 'अंकित में से सही',
    colTime: 'माध्यिका समय',
    colHints: 'संकेत (औसत)',
    ofMarked: (correct, marked) => `${marked} में से ${correct}`,
    correctMeans: '“सही” का मतलब है कि दोनों अंकन “हाँ” हैं: ग्राफ़ का सही हिस्सा, और सबूत के लिए दो रीडिंग।',
    condition: { drishti: 'दृष्टि AI', table: 'बोली गई तालिका' },
    coachingOn: 'कोचिंग चालू',
    coachingOff: 'कोचिंग बंद (अंतिम कार्य)',
    langName: { en: 'अंग्रेज़ी', hi: 'हिन्दी' },
    started: (when) => `शुरू: ${when}`,
    time: 'समय',
    notFinished: 'पूरा नहीं हुआ',
    hints: 'संकेत',
    answersSent: 'भेजे गए उत्तर',
    controlsUsed: 'दबाई गई कुंजियाँ',
    aiSuggests: 'AI का सुझाव',
    aiVerdict: { correct: 'सही', partly: 'कुछ हद तक सही', not_yet: 'अभी नहीं' },
    finalAnswer: 'अंतिम उत्तर:',
    empty: '(खाली)',
    markRight: 'क्या ग्राफ़ का सही हिस्सा बताया?',
    markTwo: 'क्या दो रीडिंग से सही ठहराया?',
    notMarked: 'अंकित नहीं',
    yes: 'हाँ',
    no: 'नहीं',
    note: 'टिप्पणी (जैसे, किस आवाज़ या निर्देश से शिक्षार्थी को उलझन हुई)',
    saveMarks: 'अंकन सहेजें',
    saving: 'सहेजा जा रहा है…',
    savedMarks: 'सहेज लिया गया।',
    showEvents: 'क्या-क्या हुआ, दिखाएँ',
    hideEvents: 'क्या-क्या हुआ, छिपाएँ',
    deleteAttempt: 'प्रयास हटाएँ',
    deleteSure: 'क्या सच में यह प्रयास हटाना है?',
    nothingLogged: 'अभी कुछ दर्ज नहीं हुआ।',
    studyEnds: 'जब अध्ययन पूरा हो जाए',
    deleteAllHelp: 'हर प्रयास और उससे जुड़ी सारी जानकारी हटाएँ। इसे वापस नहीं लाया जा सकता।',
    deleteAllConfirm: 'मुझे जो चाहिए था, वह डाउनलोड कर लिया है। पायलट का सारा डेटा हटाएँ।',
    deleteAll: 'पायलट का सारा डेटा हटाएँ',
    deletedAll: (n) => `${n} प्रयास हटाए गए।`,

    minutesSeconds: (m, s) => `${m} मिनट ${s} सेकंड`,
    seconds: (s) => `${s} सेकंड`,
    events: {
      info: 'ग्राफ़ की जानकारी',
      play: 'चलाया',
      pause: 'रोका',
      step: 'इस रीडिंग पर गए:',
      mark_start: 'हिस्से की शुरुआत चिह्नित की',
      mark_end: 'हिस्से का अंत चिह्नित किया',
      replay: 'हिस्सा दोबारा सुना',
      speed: 'गति',
      lang: 'भाषा',
      voice: 'ऐप की आवाज़',
      contrast: 'एक-सी दर वाला रूप',
      listen: 'बोलकर लिखना',
      answer: 'उत्तर',
      question: 'असिस्टेंट से पूछा',
      hint: 'संकेत माँगा',
      tutor: 'असिस्टेंट',
      final: 'अंतिम उत्तर',
    },
    // Only for controls: what the learner said is never changed.
    eventDetails: {
      play: { table: 'तालिका' },
      speed: { slow: 'धीमी', normal: 'सामान्य' },
      lang: { en: 'अंग्रेज़ी', hi: 'हिन्दी' },
      voice: { on: 'चालू', off: 'बंद' },
    },
    assistantSaid: (level, verdict, reply) =>
      `असिस्टेंट (इस्तेमाल किए संकेत ${level}${verdict ? `, AI: ${verdict}` : ''}): ${reply}`,
    assistantReply: 'असिस्टेंट का जवाब',
  },
}

// ----- Messages that come from the backend or from lib/ in English -----

const AXIS = { x: 'आड़ी अक्ष (x)', y: 'खड़ी अक्ष (y)' }
const PART = { minimum: 'शुरुआती मान', maximum: 'अंतिम मान', step: 'अंतराल' }
const N = '(-?[\\d.e+-]+)'

// [the English message, its Hindi]. Warnings are stored with the graph in
// English, so they are translated when shown. teacherWords.test.js reads the
// backend's source and fails when a message there has no Hindi here.
const MESSAGES = [
  // validation.py
  [/^The graph has no title\.$/, () => 'ग्राफ़ का शीर्षक नहीं है।'],
  [/^The (x|y) axis has no unit\.$/, (m) => `${AXIS[m[1]]} की इकाई नहीं है।`],
  [/^The (x|y) axis has no label\.$/, (m) => `${AXIS[m[1]]} का नाम नहीं है।`],
  [/^The (x|y) axis tick step must be positive\.$/, (m) => `${AXIS[m[1]]} का अंतराल शून्य से बड़ा होना चाहिए।`],
  [
    /^The (x|y) axis minimum must be smaller than its maximum\.$/,
    (m) => `${AXIS[m[1]]} का शुरुआती मान अंतिम मान से छोटा होना चाहिए।`,
  ],
  [/^The table needs at least two readings\.$/, () => 'तालिका में कम से कम दो रीडिंग होनी चाहिए।'],
  [
    /^Reading (\d+): x must be larger than the reading before it\.$/,
    (m) => `रीडिंग ${m[1]}: x पिछली रीडिंग से बड़ा होना चाहिए।`,
  ],
  [
    new RegExp(`^Reading (\\d+): (x|y) = ${N} is outside the (?:x|y) axis \\(${N} to ${N}\\)\\.$`),
    (m) => `रीडिंग ${m[1]}: ${m[2]} = ${m[3]} ${AXIS[m[2]]} की सीमा (${m[4]} से ${m[5]}) के बाहर है।`,
  ],
  [
    new RegExp(`^(x|y) = ${N} is halfway between grid lines ${N} and ${N}\\. Please check it\\.$`),
    (m) => `${m[1]} = ${m[2]} ग्रिड रेखाओं ${m[3]} और ${m[4]} के ठीक बीच में है। कृपया इसे जाँचें।`,
  ],
  [
    new RegExp(`^(x|y) = ${N} is not on a grid line \\(nearest: ${N}\\)\\. Please check it\\.$`),
    (m) => `${m[1]} = ${m[2]} किसी ग्रिड रेखा पर नहीं है (सबसे पास: ${m[3]})। कृपया इसे जाँचें।`,
  ],
  [
    new RegExp(
      `^The photo was tilted by ${N} degrees and was straightened before reading\\. Please check the values carefully\\.$`,
    ),
    (m) => `फ़ोटो ${m[1]} डिग्री तिरछी थी और पढ़ने से पहले सीधी की गई। कृपया मान ध्यान से जाँचें।`,
  ],
  [/^The model was unsure: (.*)$/s, (m) => `AI को पक्का नहीं था: ${m[1]}`],

  // main.py
  [/^There is no table yet\. Type the readings in first\.$/, () => 'अभी कोई तालिका नहीं है। पहले रीडिंग लिखें।'],
  [/^Add the question students should answer\.$/, () => 'वह प्रश्न लिखें जिसका उत्तर विद्यार्थियों को देना है।'],
  [/^No graph with this id\.$/, () => 'यह ग्राफ़ नहीं मिला।'],
  [/^No lesson with this id\.$/, () => 'यह पाठ नहीं मिला।'],
  [/^No pilot attempt with this id\.$/, () => 'यह प्रयास नहीं मिला।'],
  [/^This attempt is already finished\.$/, () => 'यह प्रयास पहले ही पूरा हो चुका है।'],
  [/^This graph is locked\. Unlock it before changing it\.$/, () => 'यह ग्राफ़ लॉक है। बदलने से पहले इसे अनलॉक करें।'],
  [/^A graph can have at most (\d+) readings\.$/, (m) => `एक ग्राफ़ में ज़्यादा से ज़्यादा ${m[1]} रीडिंग हो सकती हैं।`],
  [
    /^Only a graph that could not be read can be read again\.$/,
    () => 'केवल वही ग्राफ़ फिर से पढ़ा जा सकता है जो पढ़ा नहीं जा सका था।',
  ],
  [
    /^Only a graph waiting for review can be locked \((.+)\)\.$/,
    () => 'केवल वही ग्राफ़ लॉक किया जा सकता है जिसकी जाँच बाकी है।',
  ],
  [
    /^Confirm that you compared every reading with the photo\.$/,
    () => 'पुष्टि करें कि आपने हर रीडिंग फ़ोटो से मिला ली है।',
  ],
  [/^This graph is not locked\.$/, () => 'यह ग्राफ़ लॉक नहीं है।'],
  [/^This attempt is for another graph\.$/, () => 'यह प्रयास किसी दूसरे ग्राफ़ का है।'],
  [/^Coaching is off for this attempt\.$/, () => 'इस प्रयास के लिए कोचिंग बंद है।'],
  [
    /^The learner has not finished this attempt yet\.$/,
    () => 'शिक्षार्थी ने यह प्रयास अभी पूरा नहीं किया है।',
  ],
  [
    /^Confirm that you want to delete all pilot data\.$/,
    () => 'पुष्टि करें कि आप पायलट का सारा डेटा हटाना चाहते हैं।',
  ],
  [
    /^Something unexpected went wrong while reading the graph\. Please try again\.$/,
    () => 'ग्राफ़ पढ़ते समय कुछ गड़बड़ हो गई। कृपया फिर कोशिश करें।',
  ],

  // images.py
  [/^The file is empty\.$/, () => 'फ़ाइल खाली है।'],
  [/^The image is larger than 10 MB\.$/, () => 'चित्र 10 MB से बड़ा है।'],
  [/^The file is not a readable image\.$/, () => 'यह फ़ाइल चित्र के रूप में नहीं खुल सकी।'],
  [/^Please upload a JPEG, PNG or WEBP image\.$/, () => 'कृपया JPEG, PNG या WEBP चित्र अपलोड करें।'],

  // extractors.py
  [/^unknown error$/, () => 'अज्ञात गड़बड़ी'],
  [/^(\S+) returned a table we could not read \((.+)\)\.$/, (m) => `${m[1]} की भेजी तालिका समझ में नहीं आई (${m[2]})।`],
  [/^(\S+) refused the request \(HTTP (\d+)\): (.*)$/s, (m) => `${m[1]} ने अनुरोध पूरा नहीं किया (HTTP ${m[2]}): ${m[3]}`],
  [/^(\S+) did not answer within (\d+) seconds\.$/, (m) => `${m[1]} ने ${m[2]} सेकंड में जवाब नहीं दिया।`],
  [
    /^Could not reach Gemini \((.+)\)\. Check the internet connection\.$/,
    (m) => `Gemini से संपर्क नहीं हो सका (${m[1]})। इंटरनेट कनेक्शन जाँचें।`,
  ],

  // pilot.py
  [
    /^At least 4 of 5 learners name the stop and justify it using two readings \(coaching off\)\.$/,
    () => '5 में से कम से कम 4 शिक्षार्थी रुकने का समय बताएँ और दो रीडिंग से उसे सही ठहराएँ (कोचिंग बंद)।',
  ],

  // lib/api.js
  [/^Cannot reach the backend\. Is it running\?$/, () => 'बैकएंड से संपर्क नहीं हो सका। क्या वह चल रहा है?'],
  [
    /^The backend is not running, or it had an error \((\d+)\)\.$/,
    (m) => `बैकएंड नहीं चल रहा है, या उसमें कोई गड़बड़ी हुई (${m[1]})।`,
  ],
  [/^The backend answered (\d+)\.$/, (m) => `बैकएंड का जवाब: ${m[1]}।`],

  // lib/review.js
  [
    /^The (x|y) axis (minimum|maximum|step) is not a number\.$/,
    (m) => `${AXIS[m[1]]} का ${PART[m[2]]} संख्या नहीं है।`,
  ],
  [/^Reading (\d+): (x|y) is not a number\.$/, (m) => `रीडिंग ${m[1]}: ${m[2]} संख्या नहीं है।`],
]

function hindiFor(text) {
  for (const [pattern, write] of MESSAGES) {
    const m = pattern.exec(text)
    if (m) return write(m)
  }
  return null
}

// A message in the teacher's language. Several messages may come joined into
// one text; one we do not know stays in English rather than being hidden.
export function teacherMessage(text, lang) {
  if (lang !== 'hi' || !text) return text
  return (
    hindiFor(text) ??
    text
      .split(/(?<=\.)\s+/)
      .map((sentence) => hindiFor(sentence) ?? sentence)
      .join(' ')
  )
}

// "20/12/2026, 10:30:08 am" in Hindi; the computer's own style in English.
export function teacherDate(iso, lang) {
  return new Date(iso).toLocaleString(lang === 'hi' ? 'hi-IN' : undefined)
}

// The Hindi title when the teacher has typed one.
export function graphTitle(record, lang) {
  return (lang === 'hi' && record.hindi?.title) || record.table?.title || TEACHER[lang].untitled
}
