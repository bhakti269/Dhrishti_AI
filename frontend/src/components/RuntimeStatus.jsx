import { TEACHER } from '../lib/teacherWords.js'

export default function RuntimeStatus({ health, lang }) {
  const t = TEACHER[lang]
  if (health === undefined) return null
  const message = health === null ? t.runtimeUnavailable
    : health.judge_mode ? t.judgeStatus
      : [health.extractor === 'gemini' ? t.geminiExtractionStatus : t.mockStatus,
        health.tutor === 'gemini' ? t.geminiTutorStatus : t.offlineTutorStatus].join(' · ')
  return <div className={health === null ? 'runtime-status unavailable' : 'runtime-status'} role="status">{message}</div>
}
