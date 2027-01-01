import { DatabaseSync } from 'node:sqlite'
import type { FlagReason } from '../shared/messages.ts'
import type { GameState } from './game.ts'

/** One file in the data folder. Games are kept as JSON: they are only ever read whole. */
export class Store {
  private readonly db: DatabaseSync

  constructor(path: string) {
    this.db = new DatabaseSync(path)
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      CREATE TABLE IF NOT EXISTS games (
        code TEXT PRIMARY KEY, state TEXT NOT NULL, updated_at INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS flags (
        question TEXT NOT NULL, reason TEXT, at INTEGER NOT NULL, answer TEXT
      ) STRICT;
      -- "I was right", before it became a flag.
      CREATE TABLE IF NOT EXISTS claims (
        question TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS stats (
        question TEXT PRIMARY KEY, answered INTEGER NOT NULL, right INTEGER NOT NULL
      ) STRICT;
    `)
    if (!this.db.prepare("SELECT 1 FROM pragma_table_info('flags') WHERE name = 'answer'").get()) {
      this.db.exec('ALTER TABLE flags ADD COLUMN answer TEXT')
    }
    // The answers that the admin accepted by hand, in an older version.
    if (this.db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'accepted'").get()) {
      this.db.exec('INSERT INTO claims SELECT * FROM accepted; DROP TABLE accepted')
    }
  }

  save(state: GameState) {
    this.db
      .prepare(
        `INSERT INTO games VALUES (?, ?, ?)
         ON CONFLICT (code) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at`,
      )
      .run(state.code, JSON.stringify(state), Date.now())
  }

  load(): GameState[] {
    return this.db
      .prepare('SELECT state FROM games')
      .all()
      .map((row) => JSON.parse(String(row['state'])) as GameState)
  }

  has(code: string): boolean {
    return this.db.prepare('SELECT 1 FROM games WHERE code = ?').get(code) !== undefined
  }

  delete(code: string) {
    this.db.prepare('DELETE FROM games WHERE code = ?').run(code)
  }

  /** Nicknames and answers do not outlive their use. */
  purge(days: number) {
    this.db.prepare('DELETE FROM games WHERE updated_at < ?').run(Date.now() - days * 86_400_000)
  }

  /**
   * Returns the number of the flag; with `row`, the reason comes after the flag of that number. `answer`:
   * of who flags, perhaps a variant that the pack lacks.
   */
  flag(question: string, reason?: FlagReason, row?: number, answer?: string | null): number {
    if (row !== undefined) {
      this.db.prepare('UPDATE flags SET reason = ? WHERE rowid = ?').run(reason ?? null, row)
      return row
    }
    const insert = this.db.prepare('INSERT INTO flags VALUES (?, ?, ?, ?)')
    return Number(insert.run(question, reason ?? null, Date.now(), answer ?? null).lastInsertRowid)
  }

  asked(question: string, answered: number, right: number) {
    this.db
      .prepare(
        `INSERT INTO stats VALUES (?, ?, ?) ON CONFLICT (question) DO UPDATE SET
         answered = answered + excluded.answered, right = right + excluded.right`,
      )
      .run(question, answered, right)
  }

  /** The input for correcting the packs: no nickname in it. */
  review() {
    return {
      flags: this.db.prepare('SELECT question, reason, answer, at FROM flags ORDER BY at').all(),
      claims: this.db.prepare('SELECT question, text, at FROM claims ORDER BY at').all(),
      stats: this.db
        .prepare('SELECT question, answered, right FROM stats WHERE answered > 0 ORDER BY question')
        .all(),
    }
  }

  close() {
    this.db.close()
  }
}
