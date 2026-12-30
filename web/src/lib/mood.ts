/** Where to look: at the phones while a question is open, at the main screen in between. */
export type Mood = 'question' | 'between'

/** The colours of the whole page (`app.css`); null for those of the site. */
export function setMood(mood: Mood | null) {
  const { dataset } = document.documentElement
  if (mood) dataset['mood'] = mood
  else delete dataset['mood']
}
