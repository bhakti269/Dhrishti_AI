import { useEffect } from 'react'
import Icon from './Icon.jsx'
import { PRACTICE_STEPS, PRACTICE_WORDS } from '../lib/practice.js'
import { UI } from '../lib/words.js'

export default function PracticeGuide({
  lang, session, seen, disabled, introRef, headingRef, appVoice, inTable, playing, atLast,
  onStart, onDismiss, onExit, onNext, onBack, onFinish, onRead, onFocus, onTry, onVoice,
}) {
  const words = PRACTICE_WORDS[lang]
  const t = UI[lang]
  const stepIndex = session?.step

  useEffect(() => {
    if (stepIndex != null) headingRef.current?.focus()
  }, [stepIndex, headingRef])

  if (!session) {
    return seen ? (
      <div className="practice-reopen">
        <button ref={introRef} type="button" disabled={disabled} onClick={onStart}>{words.again}</button>
      </div>
    ) : (
      <section className="practice-card" aria-labelledby="practice-invite">
        <h2 id="practice-invite">{words.title}</h2>
        <p>{words.intro}</p>
        <div className="practice-actions">
          <button ref={introRef} className="primary" type="button" disabled={disabled} onClick={onStart}>{words.start}</button>
          <button type="button" onClick={onDismiss} disabled={disabled}>{words.skip}</button>
          <button type="button" onClick={onVoice} aria-pressed={!appVoice}><Icon name={appVoice ? 'voiceOn' : 'voiceOff'} />{appVoice ? t.voiceOn : t.voiceOff}</button>
        </div>
      </section>
    )
  }

  const step = words.steps[stepIndex]
  const ready = stepIndex === PRACTICE_STEPS.length - 1
  const action = [t.info, inTable ? t.readAll : playing ? t.pause : t.play, atLast ? t.prev : t.next][stepIndex]
  return (
    <section className="practice-card" aria-labelledby="practice-heading">
      <div className="practice-top">
        <span>{words.heading}</span>
        <span>{words.progress(stepIndex + 1, PRACTICE_STEPS.length)}</span>
      </div>
      <progress value={stepIndex + (session.tried || ready ? 1 : 0)} max={PRACTICE_STEPS.length} aria-label={words.progress(stepIndex + 1, PRACTICE_STEPS.length)} />
      <h2 id="practice-heading" tabIndex={-1} ref={headingRef}>{step.title}</h2>
      <p>{step.instruction}</p>
      <p className="practice-note">{words.shortcutHelp}</p>
      <div className="practice-actions">
        {!ready && <button className="primary" type="button" onClick={() => onTry(PRACTICE_STEPS[stepIndex])}>{action}</button>}
        <button type="button" onClick={onFocus}>{words.focus}</button>
        {appVoice && <button type="button" onClick={onRead}>{words.read}</button>}
        <button type="button" onClick={onVoice} aria-pressed={!appVoice}><Icon name={appVoice ? 'voiceOn' : 'voiceOff'} />{appVoice ? t.voiceOn : t.voiceOff}</button>
      </div>
      {!ready && <p className="practice-feedback" role="status">{session.tried ? words.tried : words.pending}</p>}
      <div className="practice-actions practice-navigation">
        <button type="button" disabled={stepIndex === 0} onClick={onBack}>{words.back}</button>
        {ready
          ? <button className="primary" type="button" onClick={onFinish}>{words.finish}</button>
          : <button className="primary" type="button" disabled={!session.tried} onClick={onNext}>{words.next}</button>}
        <button type="button" onClick={onExit}>{words.exit}</button>
      </div>
      <p className="practice-note">{words.local}</p>
    </section>
  )
}
