import { posterHost } from '../shared/pictures.ts'

/** The films whose address is kept: more than any night of games asks for. */
const most = 2000

/**
 * The addresses of film posters, given by the official service of TMDB. The key of the host goes there
 * and nowhere else: no message of this file holds it, nor the address that was asked.
 */
export class Posters {
  private readonly key: string
  private readonly service: string
  private readonly known = new Map<string, Promise<string | null>>()

  constructor(key: string, service = 'https://api.themoviedb.org') {
    this.key = key
    this.service = service
  }

  /** Null when TMDB has none, refuses, or does not answer. */
  get(film: number, lang: string): Promise<string | null> {
    const name = `${lang}:${film}`
    const known = this.known.get(name)
    if (known) return known
    const asked = this.ask(film, lang).catch(() => null)
    if (this.known.size >= most) this.known.clear()
    this.known.set(name, asked)
    // A failure may not last: the next game asks again.
    void asked.then((address) => address ?? this.known.delete(name))
    return asked
  }

  private async ask(film: number, lang: string): Promise<string | null> {
    const url = new URL(`/3/movie/${film}`, this.service)
    url.searchParams.set('language', lang)
    // The read access token is a JWT; the older key goes in the address.
    const token = this.key.includes('.')
    if (!token) url.searchParams.set('api_key', this.key)
    const answer = await fetch(url, {
      headers: { accept: 'application/json', ...(token && { authorization: `Bearer ${this.key}` }) },
      // The question waits for ten seconds at most, download included.
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
    })
    if (!answer.ok) return null
    const { poster_path: path } = (await answer.json()) as { poster_path?: unknown }
    if (typeof path !== 'string' || !/^\/[\w.-]+\.(?:jpg|png)$/.test(path)) return null
    return `https://${posterHost}/t/p/w780${path}`
  }
}
