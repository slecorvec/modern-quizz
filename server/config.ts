import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mergeRules, type Rules } from '../shared/rules.ts'
import type { FolderKind, Folders } from '../shared/types.ts'
import { logLevels, type LogLevel } from './journal.ts'

export interface Config {
  /** Address written in the QR code; null: the one the main screen was opened with. */
  publicUrl: string | null
  port: number
  host: string
  dataFolder: string
  packFolders: string[]
  /** Sound files for the blind test. Empty, like the two others: there is none. */
  musicFolder: string
  /** Videos and pictures that take the place of those online. */
  videosFolder: string
  picturesFolder: string
  /** Told to whoever creates a game, without any path. */
  folders: Folders
  /** The folders that cannot be read, for the log. */
  problems: string[]
  webFolder: string
  rules: Rules
  /** Key of TMDB, for the film posters: neither written anywhere nor sent to a screen. */
  tmdbKey?: string
  /** Only the tests change it. */
  tmdbService?: string
  keepDays: number
  logLevel: LogLevel
  /** Reverse proxies in front of the server, each of which adds an address to X-Forwarded-For. */
  proxies: number
}

const root = fileURLToPath(new URL('..', import.meta.url))

export function readConfig(env: NodeJS.ProcessEnv): Config {
  const publicUrl = env['PUBLIC_URL']?.replace(/\/+$/, '') || null
  if (publicUrl && !/^https?:\/\/[^/]+/.test(publicUrl)) {
    throw new Error('PUBLIC_URL must start with http:// or https://')
  }
  const dataFolder = env['DATA_DIR'] ?? join(root, 'data')
  mkdirSync(join(dataFolder, 'packs'), { recursive: true })
  const folders: Folders = {}
  const problems: string[] = []
  /** The path of a folder of the host, empty when it cannot be read: the game does without it. */
  const folderOf = (kind: FolderKind, usual = '') => {
    const variable = `${kind.toUpperCase()}_DIR`
    const folder = env[variable] || usual
    if (!folder) return ''
    try {
      readdirSync(folder)
      folders[kind] = 'read'
      return folder
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException
      // Nobody asked for it.
      if (!env[variable] && code === 'ENOENT') return ''
      folders[kind] = 'unreachable'
      problems.push(`${variable}: ${folder} cannot be read (${code}), the game does without it`)
      return ''
    }
  }
  const ownPacks = folderOf('packs')
  const mediaFolder = (kind: FolderKind) => folderOf(kind, join(dataFolder, kind))
  const tmdbKey = env['TMDB_KEY']?.trim()
  return {
    publicUrl,
    port: number(env, 'PORT', 8080),
    host: env['HOST'] ?? '0.0.0.0',
    dataFolder,
    packFolders: [join(root, 'packs'), join(dataFolder, 'packs'), ...(ownPacks ? [ownPacks] : [])],
    musicFolder: mediaFolder('music'),
    videosFolder: mediaFolder('videos'),
    picturesFolder: mediaFolder('pictures'),
    folders,
    problems,
    webFolder: join(root, 'web', 'dist'),
    rules: readRules(join(dataFolder, 'rules.json')),
    ...(tmdbKey && { tmdbKey }),
    keepDays: number(env, 'KEEP_DAYS', 30, 1),
    logLevel: readLevel(env['LOG_LEVEL'] || 'info'),
    proxies: number(env, 'PROXIES', 1),
  }
}

function number(env: NodeJS.ProcessEnv, name: string, fallback: number, least = 0): number {
  const value = env[name] ? Number(env[name]) : fallback
  if (!Number.isInteger(value) || value < least) {
    throw new Error(`${name} must be a whole number, ${least} or more`)
  }
  return value
}

function readLevel(value: string): LogLevel {
  const level = logLevels.find((name) => name === value)
  if (!level) throw new Error(`LOG_LEVEL must be one of ${logLevels.join(', ')}`)
  return level
}

function readRules(path: string): Rules {
  let text: string
  try {
    text = readFileSync(path, 'utf8')
  } catch {
    return mergeRules({})
  }
  try {
    return mergeRules(JSON.parse(text))
  } catch (error) {
    throw new Error(`${path}: ${(error as Error).message}`)
  }
}
