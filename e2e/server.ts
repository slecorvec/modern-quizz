import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../server/app.ts'
import { readConfig } from '../server/config.ts'
import { loadLibrary } from '../server/packs.ts'
import { Store } from '../server/store.ts'
import { mergeRules } from '../shared/rules.ts'

/** The real server and the real packs, with a disposable database and short phases. */
const folder = mkdtempSync(join(tmpdir(), 'quiz-e2e-'))
const config = readConfig({ ...process.env, DATA_DIR: folder, ADMIN_SECRET: 'e2e secret' })
config.rules = mergeRules({
  phases: { intro: 1, reading: 1, reveal: 60, ranking: 60, themeChoice: 60, resume: 1 },
  kinds: {
    risk: { questions: 2 },
    truefalse: { questions: 2 },
    hints: { questions: 1 },
  },
})
const { library } = loadLibrary(config.packFolders)
const app = await createApp(config, library, new Store(join(folder, 'quiz.sqlite')))
await app.http.listen({ port: config.port, host: '127.0.0.1' })
