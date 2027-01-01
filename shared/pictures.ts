/** Hidden pictures: the only sites that the browser of the main screen may load one from. */
export const pictureHosts = [
  'upload.wikimedia.org',
  // Where Wikimedia serves its reduced copies from.
  'thumb.wikimedia.org',
  'raw.githubusercontent.com',
  'shared.akamai.steamstatic.com',
]
/** The posters of films, whose address TMDB gives to the server. */
export const posterHost = 'image.tmdb.org'

/** An address in `https`, on one of these sites, without a name, a key or a port. */
export function allowedPicture(address: string, hosts = pictureHosts): boolean {
  let url: URL
  try {
    url = new URL(address)
  } catch {
    return false
  }
  const { protocol, host, username, password } = url
  return protocol === 'https:' && hosts.includes(host) && !username && !password
}

/**
 * How much of the picture is hidden, from 1 when the answers open to 0 at the limit. `at`: the instants
 * when the value falls; given, it goes down in steps, for a screen that asks for less motion.
 */
export function hiddenShare(seconds: number, limit: number, at?: number[]): number {
  if (at) return 1 - (at.filter((time) => time <= seconds).length - 1) / at.length
  return 1 - Math.min(1, Math.max(0, seconds) / limit)
}

/** Blur, in hundredths of the width of the picture. */
export const blurOf = (hidden: number) => 6 * hidden ** 2

/** A logo holds the name of the game: under four hundredths of its width, the name could be read. */
export const logoBlurOf = (hidden: number) => 4 + 6 * hidden ** 2

/** A brand can have three letters only, as wide as the picture: they ask for more. */
export const brandBlurOf = (hidden: number) => 6 + 8 * hidden ** 2

/** Silhouette: the light of its colours, zero for a black shape. */
export const lightOf = (seconds: number, limit: number) =>
  Math.min(1, Math.max(0, (seconds - (limit - 5)) / 5))
