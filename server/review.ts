import { join } from 'node:path'
import { readConfig } from './config.ts'
import { Store } from './store.ts'

/** Prints the review file, for the owner of the server: the network never gives it. */
const store = new Store(join(readConfig(process.env).dataFolder, 'quiz.sqlite'))
process.stdout.write(`${JSON.stringify(store.review(), null, 2)}\n`)
store.close()
