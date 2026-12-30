import { SvelteMap } from 'svelte/reactivity'
import type { PictureView, QuestionView } from '../../../shared/messages.ts'

/** Whatever takes longer is not there in time for the question. */
const patience = 8000
const inTime = <T>(work: Promise<T>) =>
  Promise.race([
    work,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('too long')), patience)),
  ])

/** Hidden pictures: the main screen loads each one before its question, and keeps it until the reveal. */
class Pictures {
  /** By question. */
  private readonly loaded = new SvelteMap<number, HTMLImageElement>()
  private readonly asked = new Set<number>()

  get(question: number | undefined): HTMLImageElement | null {
    return this.loaded.get(question ?? -1) ?? null
  }

  /** False when it cannot be shown; null when there is nothing new to say. */
  async load({ id, url }: PictureView, code: string, key: string): Promise<boolean | null> {
    if (this.asked.has(id)) return null
    this.asked.add(id)
    let own = ''
    try {
      const image = new Image()
      image.referrerPolicy = 'no-referrer'
      const show = async () => {
        const address = url ?? (await this.find(id, code, key))
        if (address.startsWith('blob:')) own = address
        image.src = address
        await image.decode()
      }
      await inTime(show())
      this.loaded.set(id, image)
      // The one of the reveal and the next one.
      for (const old of [...this.loaded.keys()].slice(0, -3)) this.drop(old)
      return true
    } catch {
      if (own) URL.revokeObjectURL(own)
      // Tried again when the server still wants this one: after "Resume", or a lost connection.
      this.asked.delete(id)
      return false
    }
  }

  /** The file of a pack, or the address of a poster. */
  private async find(id: number, code: string, key: string): Promise<string> {
    const reply = await fetch(`/api/games/${code}/picture/${id}`, { headers: { 'x-quiz-key': key } })
    if (!reply.ok) throw new Error('missing')
    if (reply.headers.get('content-type')?.startsWith('application/json')) {
      return ((await reply.json()) as { url: string }).url
    }
    return URL.createObjectURL(await reply.blob())
  }

  private drop(id: number) {
    const image = this.loaded.get(id)
    if (image?.src.startsWith('blob:')) URL.revokeObjectURL(image.src)
    this.loaded.delete(id)
    this.asked.delete(id)
  }
}
export const pictures = new Pictures()

/** Kept so that the browser does not forget the flags of the next question before it is shown. */
let ahead: HTMLImageElement[] = []
/** The flags of a question are on the phone before it says that it is ready; without them, it plays too. */
export async function loadFlags({ flag, flags = [] }: QuestionView): Promise<void> {
  const addresses = flag ? [flag, ...flags] : flags
  if (addresses.length === 0) return
  ahead = addresses.map((address) => Object.assign(new Image(), { src: address }))
  await inTime(Promise.all(ahead.map((image) => image.decode()))).catch(() => {})
}
