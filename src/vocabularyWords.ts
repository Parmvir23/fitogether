type Word = { id: string; term: string; meaning: string; example: string }
export type PunjabiWord = Word & { pronunciation: string; exampleTranslation: string }
export type VocabularyWord = Word | PunjabiWord

// Each day pairs two learning entries. Meanings and examples are written for learners.
const entries = [
  ['ਹੌਸਲਾ', 'hausla', 'Courage or confidence to face something difficult.', 'ਉਸ ਨੇ ਹੌਸਲਾ ਨਹੀਂ ਛੱਡਿਆ।', 'She did not lose courage.', 'Resolve', 'Firm determination to do something.', 'She showed resolve by sticking with a difficult project.'],
  ['ਜਿਗਿਆਸਾ', 'jigiāsā', 'A desire to know or learn more.', 'ਉਸ ਦੀ ਜਿਗਿਆਸਾ ਨੇ ਉਸ ਨੂੰ ਸਵਾਲ ਪੁੱਛਣ ਲਈ ਪ੍ਰੇਰਿਆ।', 'Her curiosity prompted her to ask questions.', 'Inquisitive', 'Eager to learn or ask questions.', 'The inquisitive student asked how the machine worked.'],
  ['ਧੀਰਜ', 'dhīraj', 'Patience, especially while waiting or facing difficulty.', 'ਧੀਰਜ ਨਾਲ ਕੰਮ ਕਰੋ।', 'Work patiently.', 'Composure', 'A calm and steady manner, especially under pressure.', 'He kept his composure when the plans suddenly changed.'],
  ['ਅਭਿਆਸ', 'abhiās', 'Practice or repeated effort to improve a skill.', 'ਮੈਂ ਹਰ ਰੋਜ਼ ਲਿਖਣ ਦਾ ਅਭਿਆਸ ਕਰਦਾ ਹਾਂ।', 'I practise writing every day.', 'Deliberate', 'Done intentionally and with care.', 'She made a deliberate choice to practise the hardest passage first.'],
  ['ਤਜਰਬਾ', 'tajarbā', 'Experience gained by doing or living through something.', 'ਮੈਨੂੰ ਇਸ ਕੰਮ ਦਾ ਤਜਰਬਾ ਹੈ।', 'I have experience with this work.', 'Insight', 'A clear or deep understanding of something.', 'The conversation gave him insight into how the team worked.'],
  ['ਉਤਸ਼ਾਹ', 'utshāh', 'Enthusiasm or eagerness.', 'ਬੱਚੇ ਬੜੇ ਉਤਸ਼ਾਹ ਨਾਲ ਖੇਡੇ।', 'The children played with great enthusiasm.', 'Zeal', 'Strong enthusiasm for a goal or activity.', 'She approached the community project with zeal.'],
  ['ਸਹਿਯੋਗ', 'sahiyog', 'Cooperation or help given to carry out a task.', 'ਤੁਹਾਡੇ ਸਹਿਯੋਗ ਲਈ ਧੰਨਵਾਦ।', 'Thank you for your cooperation.', 'Collaborate', 'To work with others to achieve something.', 'The two groups collaborated on a neighbourhood garden.'],
  ['ਕੋਸ਼ਿਸ਼', 'koshish', 'An attempt or an effort.', 'ਇੱਕ ਵਾਰ ਫਿਰ ਕੋਸ਼ਿਸ਼ ਕਰੋ।', 'Try one more time.', 'Endeavour', 'A serious effort to do something.', 'Restoring the old library was a shared endeavour.'],
  ['ਆਦਤ', 'ādat', 'A habit or something you do regularly.', 'ਸਵੇਰੇ ਪੜ੍ਹਨਾ ਮੇਰੀ ਆਦਤ ਹੈ।', 'Reading in the morning is my habit.', 'Consistent', 'Steady in how often or how well something is done.', 'A consistent routine helped her practise every week.'],
  ['ਵਿਚਾਰ', 'vichār', 'A thought, idea or opinion.', 'ਮੇਰੇ ਕੋਲ ਇੱਕ ਵਿਚਾਰ ਹੈ।', 'I have an idea.', 'Contemplate', 'To think carefully about something for a period of time.', 'He took a walk to contemplate his options.'],
  ['ਫ਼ੈਸਲਾ', 'faislā', 'A decision made after considering choices.', 'ਅਸੀਂ ਮਿਲ ਕੇ ਫ਼ੈਸਲਾ ਕੀਤਾ।', 'We made the decision together.', 'Discerning', 'Able to notice and judge differences thoughtfully.', 'A discerning reader checks who wrote a claim and what supports it.'],
  ['ਸਬਰ', 'sabar', 'Patience or restraint when something takes time.', 'ਥੋੜ੍ਹਾ ਸਬਰ ਰੱਖੋ।', 'Have a little patience.', 'Persevere', 'To keep going despite difficulty.', 'She persevered until she could read a full page aloud.'],
  ['ਨਿਮਰਤਾ', 'nimratā', 'Humility or modesty in how you act.', 'ਉਸ ਨੇ ਨਿਮਰਤਾ ਨਾਲ ਜਵਾਬ ਦਿੱਤਾ।', 'She answered with humility.', 'Gracious', 'Kind and considerate in manner.', 'He gave a gracious reply to the criticism.'],
  ['ਸਮਝ', 'samajh', 'Understanding or the ability to make sense of something.', 'ਮੈਨੂੰ ਇਹ ਗੱਲ ਸਮਝ ਆ ਗਈ।', 'I understood this point.', 'Nuance', 'A small difference in meaning, feeling or expression.', 'The example showed a nuance that the translation had missed.'],
  ['ਸੰਤੁਲਨ', 'santulan', 'Balance between different parts or demands.', 'ਕੰਮ ਅਤੇ ਆਰਾਮ ਵਿਚ ਸੰਤੁਲਨ ਰੱਖੋ।', 'Keep a balance between work and rest.', 'Moderation', 'Avoiding extremes or excess.', 'She enjoyed sweets in moderation.'],
  ['ਖੋਜ', 'khoj', 'A search, investigation or discovery.', 'ਉਹ ਨਵੀਆਂ ਕਿਤਾਬਾਂ ਦੀ ਖੋਜ ਕਰ ਰਿਹਾ ਹੈ।', 'He is looking for new books.', 'Investigate', 'To examine something carefully to learn the facts.', 'The reporter investigated where the figures came from.'],
  ['ਸੁਝਾਅ', 'sujhāa', 'A suggestion or proposal.', 'ਤੁਹਾਡਾ ਸੁਝਾਅ ਚੰਗਾ ਹੈ।', 'Your suggestion is good.', 'Constructive', 'Helpful in improving something or solving a problem.', 'Her constructive feedback helped us revise the draft.'],
  ['ਤਰੱਕੀ', 'tarakkī', 'Progress, advancement or improvement.', 'ਉਸ ਨੇ ਪੜ੍ਹਾਈ ਵਿੱਚ ਤਰੱਕੀ ਕੀਤੀ ਹੈ।', 'She has made progress in her studies.', 'Incremental', 'Happening in a series of small steps.', 'Incremental changes made the route easier to follow.'],
  ['ਜ਼ਿੰਮੇਵਾਰੀ', 'zimmevārī', 'A duty or something you are expected to look after.', 'ਇਹ ਮੇਰੀ ਜ਼ਿੰਮੇਵਾਰੀ ਹੈ।', 'This is my responsibility.', 'Accountable', 'Expected to explain or take responsibility for your actions.', 'Each team member was accountable for a part of the plan.'],
  ['ਲਚਕ', 'lachak', 'Flexibility or the ability to bend or adapt.', 'ਯੋਜਨਾ ਵਿੱਚ ਕੁਝ ਲਚਕ ਹੋਣੀ ਚਾਹੀਦੀ ਹੈ।', 'The plan should have some flexibility.', 'Adaptable', 'Able to change when the situation changes.', 'The schedule was adaptable when people needed extra time.'],
  ['ਦਇਆ', 'daiā', 'Compassion or kindness toward someone in difficulty.', 'ਉਸ ਨੇ ਜਾਨਵਰਾਂ ਨਾਲ ਦਇਆ ਦਾ ਸਲੂਕ ਕੀਤਾ।', 'She treated the animals with compassion.', 'Empathy', 'The ability to understand what someone else is feeling.', 'Listening without interrupting gave her a chance to show empathy.'],
] as const

const days = entries.map(([term, pronunciation, meaning, example, exampleTranslation, englishTerm, englishMeaning, englishExample]) => ({
  punjabi: { id: `pa:${term}`, term, pronunciation, meaning, example, exampleTranslation },
  english: { id: `en:${englishTerm}`, term: englishTerm, meaning: englishMeaning, example: englishExample },
}))
const words = new Map<string, VocabularyWord>(days.flatMap(({ punjabi, english }) => [[punjabi.id, punjabi], [english.id, english]]))

export function vocabularyForDate(date: Date) {
  // Calendar days follow the user's device, including across daylight saving time.
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000)
  return days[((day % days.length) + days.length) % days.length]!
}

export function savedVocabulary(raw: string | null) {
  try {
    const ids: unknown = JSON.parse(raw ?? '[]')
    if (!Array.isArray(ids)) return []
    return [...new Set(ids)].flatMap(id => {
      const word = typeof id === 'string' ? words.get(id) : undefined
      return word ? [word] : []
    })
  } catch { return [] }
}
