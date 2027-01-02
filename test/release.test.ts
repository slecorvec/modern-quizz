import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(import.meta.dirname, '..')

/** A repository of its own, with one commit per pull request merged. */
function repository() {
  const cwd = mkdtempSync(join(tmpdir(), 'quiz-release-'))
  const run = (command: string, args: string[]) =>
    execFileSync(command, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  const git = (...args: string[]) => run('git', args)
  git('init', '--quiet')
  git('config', 'user.name', 'test')
  git('config', 'user.email', 'test@example.org')
  git('config', 'commit.gpgsign', 'false')
  git('config', 'tag.gpgsign', 'false')
  // As the CI does.
  const cliff = (...args: string[]) =>
    run(process.execPath, [
      join(root, 'node_modules/git-cliff/lib/cli/cli.js'),
      ...['--config', join(root, '.github/cliff.toml'), ...args],
    ])
  return {
    merge: (...message: string[]) => {
      git('commit', '--quiet', '--allow-empty', ...message.flatMap((part) => ['-m', part]))
    },
    next: () => cliff('--bumped-version'),
    notes: () => cliff('--bump', '--unreleased'),
    release: () => git('tag', cliff('--bumped-version')),
  }
}

describe('versions', () => {
  it('[REL-01] each merge has its version, by the type of its title', () => {
    const { merge, next, release } = repository()
    merge('Add the first playable version (#1)')
    expect(next()).toBe('v0.1.0')
    release()
    const after: [string[], string][] = [
      [['fix: keep the button on a small phone (#2)'], 'v0.1.1'],
      [['docs: say how to install (#3)'], 'v0.1.2'],
      [['chore(deps): bump fastify (#4)'], 'v0.1.3'],
      [['feat(desktop): add an application (#5)'], 'v0.2.0'],
      [['feat!: forget the older games (#6)'], 'v0.3.0'],
      [['fix: change the packs (#7)', 'BREAKING CHANGE: the older ones are refused'], 'v0.4.0'],
      [['Forgotten rule (#8)'], 'v0.4.1'],
    ]
    for (const [message, version] of after) {
      merge(...message)
      expect(next(), message[0]).toBe(version)
      release()
    }
  }, 60_000)

  it('[REL-02] the notes hold every merge since the last version, and nothing else', () => {
    const { merge, notes, release } = repository()
    merge('feat: first (#1)')
    release()
    merge('fix: keep the button (#2)', 'A long description\n\n- that stays out')
    merge('feat(desktop): add an application (#3)')
    merge('ci: run faster (#4)')
    merge('refactor!: drop the older games (#5)')
    const [title, ...lines] = notes().split('\n').filter(Boolean)
    expect(title).toMatch(/^## v0\.2\.0 \(\d{4}-\d\d-\d\d\)$/)
    expect(lines).toEqual([
      '### Breaking changes',
      '- Drop the older games (#5)',
      '### New',
      '- **desktop**: Add an application (#3)',
      '### Fixed',
      '- Keep the button (#2)',
      '### Other changes',
      '- Run faster (#4)',
    ])
  }, 60_000)

  it('[REL-03] a title that does not follow the rule is refused', () => {
    const workflow = readFileSync(join(root, '.github/workflows/pr-title.yml'), 'utf8')
    const script = workflow.split('run: |\n')[1]!.replace(/^ {10}/gm, '')
    const accepted = (title: string) => {
      try {
        execFileSync('bash', ['-e', '-c', script], { env: { ...process.env, TITLE: title }, stdio: 'ignore' })
        return true
      } catch {
        return false
      }
    }
    for (const title of [
      'feat: add a desktop application',
      'fix(web): keep the button',
      'feat!: forget the older games',
      'chore(deps): bump the npm group across 1 directory with 5 updates',
      'Revert "feat: add a desktop application"',
    ]) {
      expect(accepted(title), title).toBe(true)
    }
    for (const title of [
      'Add a desktop application',
      'feature: add a desktop application',
      'feat add a desktop application',
      'feat:add a desktop application',
      'feat: add a desktop application.',
      'Feat: add a desktop application',
      'feat: ',
    ]) {
      expect(accepted(title), title).toBe(false)
    }
  })
})
