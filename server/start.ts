import { join } from 'node:path'
import { createApp, type App } from './app.ts'
import type { Config } from './config.ts'
import { loadLibrary } from './packs.ts'
import { Store } from './store.ts'

/** What the container and the desktop application share: all but the address to listen on. */
export async function start(config: Config, warn = (text: string) => console.warn(text)): Promise<App> {
  const { library, problems } = loadLibrary(
    config.packFolders,
    config.musicFolder,
    !!config.tmdbKey,
    { videos: config.videosFolder, pictures: config.picturesFolder },
  )
  for (const problem of config.problems) warn(`Folders: ${problem}`)
  for (const problem of problems) warn(`Packs: ${problem}`)
  const count = library.packs.reduce(
    (sum, { questions }) => sum + Object.values(questions).reduce((n, list) => n + list.length, 0),
    0,
  )
  console.log(`${count} questions in ${library.packs.length} packs`)
  return createApp(config, library, new Store(join(config.dataFolder, 'quiz.sqlite')))
}
