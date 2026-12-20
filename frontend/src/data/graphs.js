// Verified graph tables (format: docs/graph-table-format.md).
// Graphs a teacher locks come from the backend; these two always work offline.
// They are typed in by hand and checked (backend/app/samples.py has the same two).

export const GRAPHS = [
  {
    id: 'bus-a',
    title: { en: 'Distance-time graph of bus A', hi: 'बस A का दूरी-समय ग्राफ़' },
    question: {
      en: 'When did bus A stop, and how do you know?',
      hi: 'बस A कब रुकी, और आपको कैसे पता चला?',
    },
    x_axis: { label: { en: 'Time', hi: 'समय' }, unit: 'minutes', min: 0, max: 10, tick_step: 1 },
    y_axis: { label: { en: 'Distance', hi: 'दूरी' }, unit: 'km', min: 0, max: 4, tick_step: 1 },
    points: [
      { x: 0, y: 0 },
      { x: 2, y: 1 },
      { x: 4, y: 2 },
      { x: 7, y: 2 },
      { x: 9, y: 3 },
    ],
    status: 'LOCKED',
  },
  {
    // A second bus to compare against, as the Round 1 proposal describes.
    id: 'bus-b',
    title: { en: 'Distance-time graph of bus B', hi: 'बस B का दूरी-समय ग्राफ़' },
    question: {
      en: 'How did bus B move? Explain using two readings.',
      hi: 'बस B कैसे चली? दो रीडिंग से समझाइए।',
    },
    x_axis: { label: { en: 'Time', hi: 'समय' }, unit: 'minutes', min: 0, max: 10, tick_step: 1 },
    y_axis: { label: { en: 'Distance', hi: 'दूरी' }, unit: 'km', min: 0, max: 4, tick_step: 1 },
    points: [
      { x: 0, y: 0 },
      { x: 2, y: 1 },
      { x: 4, y: 2 },
      { x: 6, y: 3 },
      { x: 8, y: 4 },
    ],
    status: 'LOCKED',
  },
]
