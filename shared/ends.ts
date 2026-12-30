/** "Du … au …", "De la … à la …": the article of each end. */
const french = /^(du|de la|de l[’']|des) (.+?) (au|à la|à l[’']|aux) (.+?)\.?$/i
const english = /^from (.+?) to (.+?)\.?$/i
const articles: Record<string, string> = {
  du: 'le ',
  au: 'le ',
  'de la': 'la ',
  'à la': 'la ',
  'de l’': 'l’',
  'à l’': 'l’',
  des: 'les ',
  aux: 'les ',
}
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/**
 * The two ends of a timeline, read in its sentence: "Du plus ancien au plus récent" gives "Le plus
 * ancien" and "Le plus récent". Null when it has another form.
 */
export function endsOf(direction: string): [first: string, last: string] | null {
  // The elided article touches its word.
  const text = direction.trim().replace(/\s+/g, ' ').replace(/ (l)[’'](?=\S)/gi, ' $1’ ')
  const named = french.exec(text)
  if (named) {
    const end = (link: string, words: string) =>
      capital(articles[link.toLowerCase().replaceAll("'", '’')]! + words)
    return [end(named[1]!, named[2]!), end(named[3]!, named[4]!)]
  }
  const said = english.exec(text)
  return said && [capital(said[1]!), capital(said[2]!)]
}
