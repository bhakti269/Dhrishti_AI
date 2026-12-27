// Which picture of the robot goes with what the assistant is doing now.
// It only repeats what the words already say, so it needs no text of its own.
export function robotPose(tutor, listening) {
  if (listening) return 'listen'
  if (tutor.busy) return 'think'
  const last = tutor.turns.at(-1)
  if (tutor.error || last?.role !== 'tutor') return 'welcome'
  return last.verdict === 'correct' ? 'celebrate' : 'explain'
}

// On its button the robot goes through all its poses. It stops when the
// assistant opens, and never moves if the device asks for less motion.
export function restingRobot() {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'welcome' : 'moving'
}
