import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

/**
 * Writes `server/flags/countries.json`: `node tools/flags.ts`, after a change in `tools/flags/` or in a
 * drawing. The colours and the resemblances are measured on the drawings, in Chromium.
 */

const root = join(import.meta.dirname, '..')
const drawings = join(root, 'server/flags/svg')
const lines = (name: string) =>
  readFileSync(join(root, 'tools/flags', name), 'utf8')
    .split('\n')
    .filter((line) => line && !line.startsWith('#'))

const colours = ['red', 'yellow', 'green', 'blue', 'white', 'black'] as const
interface Measure {
  /** Small picture, in colours then in shades of grey, from 0 to 1. */
  small: number[]
  grey: number[]
  /** Share of the pixels that are surely of a colour, then of those that may be. */
  sure: number[]
  maybe: number[]
}

/** Runs in the page. */
async function measure(source: string): Promise<Measure> {
  const image = new Image()
  image.src = `data:image/svg+xml;base64,${source}`
  await image.decode()
  const draw = (width: number, height: number) => {
    const context = new OffscreenCanvas(width, height).getContext('2d')!
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, 0, 0, width, height)
    return context.getImageData(0, 0, width, height).data
  }
  const small: number[] = []
  const grey: number[] = []
  const large = draw(480, 320)
  // Averaged here: the browser would only look at some of the pixels.
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 24; x++) {
      const sum = [0, 0, 0]
      for (let j = 0; j < 20; j++) {
        for (let i = 0; i < 20; i++) {
          const at = ((y * 20 + j) * 480 + x * 20 + i) * 4
          for (const c of [0, 1, 2]) sum[c]! += large[at + c]!
        }
      }
      const [r, g, b] = sum.map((value) => value / 400 / 255) as [number, number, number]
      small.push(r, g, b)
      grey.push(0.2126 * r + 0.7152 * g + 0.0722 * b)
    }
  }
  const sure = [0, 0, 0, 0, 0, 0]
  const maybe = [0, 0, 0, 0, 0, 0]
  for (let at = 0; at < large.length; at += 4) {
    if (large[at + 3]! < 250) continue
    const [r, g, b] = [large[at]!, large[at + 1]!, large[at + 2]!].map((v) => v / 255) as [number, number, number]
    const most = Math.max(r, g, b)
    const gap = most - Math.min(r, g, b)
    const strong = most === 0 ? 0 : gap / most
    const turn = gap === 0 ? 0 : most === r ? ((g - b) / gap + 6) % 6 : most === g ? (b - r) / gap + 2 : (r - g) / gap + 4
    const hue = turn * 60
    const within = (low: number, high: number) => hue >= low && hue <= high
    const vivid = strong > 0.5 && most > 0.35
    const tinted = strong > 0.2 && most > 0.15
    const red = (low: number, high: number) => hue >= low || hue <= high
    const tests = [
      [vivid && most > 0.6 && red(345, 12), tinted && red(325, 32)],
      [vivid && most > 0.8 && within(42, 60), tinted && within(26, 72)],
      [vivid && within(90, 165), tinted && within(68, 185)],
      [vivid && within(195, 245), tinted && within(172, 275)],
      [strong < 0.05 && most > 0.95, strong < 0.2 && most > 0.75],
      [most < 0.15, most < 0.3],
    ]
    tests.forEach(([one, other], i) => {
      if (one) sure[i]!++
      if (other) maybe[i]!++
    })
  }
  const share = (count: number) => count / (large.length / 4)
  return { small, grey, sure: sure.map(share), maybe: maybe.map(share) }
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
const gap = (a: number[], b: number[]) => mean(a.map((value, i) => Math.abs(value - b[i]!)))
/** Without the shades themselves: what is left is the shape. */
const shape = (grey: number[]) => {
  const middle = mean(grey)
  const spread = Math.sqrt(mean(grey.map((value) => (value - middle) ** 2))) || 1
  return grey.map((value) => (value - middle) / spread)
}

const browser = await chromium.launch(
  process.env['CHROMIUM'] ? { executablePath: process.env['CHROMIUM'] } : {},
)
const page = await browser.newPage()
const flags: {
  code: string
  level: number
  region: string
  article: string
  fr: string
  en: string
  measure: Measure
}[] = []
for (const line of lines('names.txt')) {
  const [, code, level, region, article, fr, en] =
    /^(\w\w) (\d) (\w\w) (\S+) (.+) \| (.+)$/.exec(line)!
  const source = readFileSync(join(drawings, `${code}.svg`)).toString('base64')
  const country = { code: code!, level: Number(level), region: region!, article: article! }
  flags.push({ ...country, fr: fr!, en: en!, measure: await page.evaluate(measure, source) })
}
await browser.close()

const symbols = Object.fromEntries(
  lines('symbols.txt').map((line) => {
    const [, name, sure, doubt] = /^(\w+): ([\w ]+) \| ([\w ]+)$/.exec(line)!
    const list = (text: string) => text.trim().split(' ')
    for (const code of [...list(sure!), ...list(doubt!)]) {
      if (!flags.some((flag) => flag.code === code)) throw new Error(`symbols.txt: ${name}: ${code}`)
    }
    return [name!, { sure: list(sure!), doubt: list(doubt!) }]
  }),
)
const bands = lines('bands.txt').join(' ').split(' ')
const twins = lines('twins.txt').map((line) => line.split(' '))

const of: Record<string, string> = { "e'": 'de l’', "d'": 'd’', la: 'de la ' }
const result = flags.map(({ code, level, region, article, fr, en, measure }) => {
  const others = flags.filter((flag) => flag.code !== code)
  const distance = (other: (typeof flags)[number]) =>
    gap(measure.small, other.measure.small) + 1.5 * gap(measure.sure, other.measure.sure)
  const greys = (other: (typeof flags)[number]) =>
    gap(shape(measure.grey), shape(other.measure.grey))
  const near = others.toSorted((a, b) => distance(a) - distance(b))
  const has = [
    ...colours.filter((_, i) => measure.sure[i]! >= 0.08),
    ...Object.keys(symbols).filter((name) => symbols[name]!.sure.includes(code)),
  ]
  const doubt = [
    ...colours.filter((_, i) => measure.sure[i]! < 0.08 && measure.maybe[i]! >= 0.002),
    ...Object.keys(symbols).filter((name) => symbols[name]!.doubt.includes(code)),
  ]
  return {
    code,
    level,
    region,
    fr,
    of: `${of[article] ?? `${article} `}${fr}`,
    en,
    has,
    doubt,
    ...(bands.includes(code) && { bands: true }),
    near: near.slice(0, 12).map((other) => other.code),
    twins: twins.filter((pair) => pair.includes(code)).flat().filter((other) => other !== code),
    greyTwins: others.filter((other) => greys(other) < 0.35).map((other) => other.code),
  }
})
writeFileSync(
  join(root, 'server/flags/countries.json'),
  `[\n${result.map((entry) => `  ${JSON.stringify(entry)}`).join(',\n')}\n]\n`,
)
