import { mkdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mergeRules, type Rules } from '../shared/rules.ts'

export interface Config {
  adminSecret: string
  /** Address written in the QR code; null: the one the main screen was opened with. */
  publicUrl: string | null
  port: number
  host: string
  dataFolder: string
  packFolders: string[]
  webFolder: string
  rules: Rules
  keepDays: number
}

const root = fileURLToPath(new URL('..', import.meta.url))

export function readConfig(env: NodeJS.ProcessEnv): Config {
  const adminSecret = env['ADMIN_SECRET'] ?? ''
  if (adminSecret.length < 8) {
    throw new Error('ADMIN_SECRET is required, with 8 characters or more')
  }
  const publicUrl = env['PUBLIC_URL']?.replace(/\/+$/, '') || null
  if (publicUrl && !/^https?:\/\/[^/]+/.test(publicUrl)) {
    throw new Error('PUBLIC_URL must start with http:// or https://')
  }
  const dataFolder = env['DATA_DIR'] ?? join(root, 'data')
  mkdirSync(join(dataFolder, 'packs'), { recursive: true })
  const ownPacks = env['PACKS_DIR'] ? [env['PACKS_DIR']] : []
  for (const folder of ownPacks) {
    if (!statSync(folder, { throwIfNoEntry: false })?.isDirectory()) {
      throw new Error(`PACKS_DIR: ${folder} is not a folder`)
    }
  }
  return {
    adminSecret,
    publicUrl,
    port: number(env, 'PORT', 8080),
    host: env['HOST'] ?? '0.0.0.0',
    dataFolder,
    packFolders: [join(root, 'packs'), join(dataFolder, 'packs'), ...ownPacks],
    webFolder: join(root, 'web', 'dist'),
    rules: readRules(join(dataFolder, 'rules.json')),
    keepDays: number(env, 'KEEP_DAYS', 30, 1),
  }
}

function number(env: NodeJS.ProcessEnv, name: string, fallback: number, least = 0): number {
  const value = env[name] ? Number(env[name]) : fallback
  if (!Number.isInteger(value) || value < least) {
    throw new Error(`${name} must be a whole number, ${least} or more`)
  }
  return value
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
