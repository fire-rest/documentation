#!/usr/bin/env node
/**
 * ¿Qué llegó a producción desde la última vez que se documentó un área? Solo lee (hace `git fetch`).
 *
 *   node .claude/skills/documentar/whats-new.mjs kds
 *   node .claude/skills/documentar/whats-new.mjs                    # resumen de todas las áreas
 *   node .claude/skills/documentar/whats-new.mjs kds --since=2026-10-01 --all
 *
 * Desde dónde cuenta, en este orden:
 *   1. `--since=AAAA-MM-DD`;
 *   2. la marca `Docs-Reviewed: <área> <repo>@<sha>` más reciente en los commits de origin/main;
 *   3. la fecha de la última entrada del changelog que habla del área.
 *
 * Con una fecha no se filtran commits por su fecha: se busca cómo estaba la rama de producción ese
 * día y se compara con hoy. Así entra lo que se programó antes y salió a producción después.
 *
 * Los repos se buscan al lado de este (o en FIRE_REPOS_DIR). Pruebas: node --test .claude/skills/documentar
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

/** Rama que está en producción y rama de integración de cada repo. */
export const REPOS = {
  XMART_BACKOFFICE: { prod: 'origin/release/latam', dev: 'origin/develop' },
  'fire-kds': { prod: 'origin/main', dev: 'origin/develop' },
  'fire-boh': { prod: 'origin/main', dev: 'origin/develop' },
  'FIRE-POS': { prod: 'origin/main', dev: 'origin/develop' },
  'fire-spark': { prod: 'origin/main' },
  'fire-printing-agent-android': { prod: 'origin/main' },
}

const APP = 'src/app/(dashboard)'

/** `match`: cómo se reconoce el área en el changelog. `repos`: dónde vive su código ([] = todo el repo). */
export const AREAS = {
  kds: {
    match: /\bKDS\b|\/manuals\/kds\//i,
    repos: {
      'fire-kds': [],
      XMART_BACKOFFICE: [
        'src/modules/kds',
        'src/modules/restaurant-os/kds-timing',
        'src/modules/restaurant-os/kds-station-timing',
        `${APP}/kds`,
        `${APP}/restaurant-os/reports/kds-timing`,
      ],
    },
  },
  boh: {
    match: /\bBOH\b|\/manuals\/boh\//i,
    repos: { 'fire-boh': [], XMART_BACKOFFICE: ['src/modules/boh', `${APP}/boh`] },
  },
  pos: {
    match: /\bPOS\b|\/manuals\/pos\//,
    repos: { 'FIRE-POS': [], XMART_BACKOFFICE: ['src/modules/fire-pos', `${APP}/pos`] },
  },
  kiosk: {
    match: /\bkiosks?\b|\/manuals\/kiosk\//i,
    repos: {
      'fire-spark': ['templates/kiosk-template'],
      XMART_BACKOFFICE: ['src/modules/kiosks', 'src/modules/spark-kiosks', `${APP}/kiosks`, `${APP}/spark-kiosks`],
    },
  },
  ecommerce: {
    match: /\becommerce\b/i,
    repos: { XMART_BACKOFFICE: ['src/modules/ecommerce', `${APP}/ecommerce`] },
  },
  'fire-agent': {
    match: /Fire Agent|\/manuals\/fire-agent\//i,
    repos: { 'fire-printing-agent-android': [] },
  },
  backoffice: {
    match: /\bbackoffice\b|\/manuals\/(backoffice|payments)\//i,
    repos: {
      XMART_BACKOFFICE: ['src/modules/restaurant-os', 'src/modules/catalogs', 'src/modules/terminals', `${APP}/restaurant-os`],
    },
  },
  integrations: {
    match: /\bintegrations\b|\/(api-reference|events|guides|fiscal)\//i,
    repos: {
      XMART_BACKOFFICE: ['src/app/api', 'src/modules/aggregators', 'src/modules/developers', 'src/modules/restaurant-os/integration-flows', 'src/modules/restaurant-os/order-injection'],
    },
  },
}

// ─── Parte pura ──────────────────────────────────────────────────────────────

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']

/** Entradas del changelog en inglés, en el orden del archivo. */
export function parseChangelog(text) {
  return text.replace(/\r\n/g, '\n').split(/^## /m).slice(1).map(block => {
    const title = block.split('\n', 1)[0].trim()
    const m = title.match(/^(\d{1,2}) ([A-Za-z]+) (\d{4})/)
    const month = m ? MONTHS.indexOf(m[2].toLowerCase()) : -1
    const date = month >= 0 ? `${m[3]}-${String(month + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}` : null
    return { title, date, audience: block.match(/^\*\*For:\*\*(.*)$/m)?.[1].trim() ?? '', body: block }
  })
}

/**
 * La entrada más nueva del área. Si la entrada dice para quién es, manda esa línea y el título: una
 * mención de paso en el cuerpo no cuenta, porque correría el punto de partida y escondería cambios.
 */
export function lastEntryFor(entries, match) {
  const hits = entries.filter(e => e.date && match.test(e.audience ? `${e.title}\n${e.audience}` : e.body))
  return hits.sort((a, b) => b.date.localeCompare(a.date))[0] ?? null
}

/** `kds fire-kds@abc1234` → sha, para el área y el repo pedidos. `lines` va del más nuevo al más viejo. */
export function reviewedSha(lines, area, repo) {
  for (const line of lines) {
    const m = line.trim().match(/^(\S+)\s+(\S+)@([0-9a-f]{7,40})$/i)
    if (m && m[1] === area && m[2] === repo) return m[3]
  }
  return null
}

/** Lo que casi nunca nota una persona; se cuenta, y se lista con --all. */
export function isInternal(subject) {
  return /^(test|tests|chore|ci|build|docs|style|refactor)(\([^)]*\))?!?:/i.test(subject)
}

// ─── Git ─────────────────────────────────────────────────────────────────────

function git(dir, args) {
  return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}
function tryGit(dir, args) {
  try { return git(dir, args) } catch { return null }
}
const lines = text => (text ? text.split('\n') : [])

function log(dir, range, paths, extra = []) {
  const out = git(dir, ['log', '--no-merges', '--format=%h %cs %s', ...extra, range, '--', ...(paths.length ? paths : ['.'])])
  return lines(out).map(l => ({ sha: l.split(' ', 1)[0], text: l, subject: l.split(' ').slice(2).join(' ') }))
}

function printCommits(commits, all) {
  const internal = commits.filter(c => isInternal(c.subject))
  for (const c of all ? commits : commits.filter(c => !isInternal(c.subject))) console.log(`    ${c.text}`)
  if (internal.length && !all) console.log(`    (+ ${internal.length} internos: test, chore, ci, docs, refactor… se ven con --all)`)
}

function report(areaName, ctx) {
  const area = AREAS[areaName]
  const entry = lastEntryFor(ctx.entries, area.match)
  console.log(`\n■ ${areaName}`)
  console.log(`  última entrada del changelog: ${entry ? entry.title : 'ninguna'}`)

  for (const [repo, paths] of Object.entries(area.repos)) {
    const dir = path.join(ctx.reposDir, repo)
    if (!fs.existsSync(path.join(dir, '.git'))) {
      console.log(`\n  ⚠ ${repo}: SIN REVISAR, no está clonado en ${ctx.reposDir}`)
      continue
    }
    if (!ctx.fetched.has(repo)) {
      if (tryGit(dir, ['fetch', '--quiet', 'origin']) === null) console.log(`\n  ⚠ ${repo}: falló git fetch, puede estar atrasado`)
      ctx.fetched.add(repo)
    }
    const { prod, dev } = REPOS[repo]
    const head = tryGit(dir, ['rev-parse', '--short=10', prod])
    if (!head) { console.log(`\n  ⚠ ${repo}: SIN REVISAR, no existe ${prod}`); continue }

    let base = null
    let origin = ''
    const marked = ctx.since ? null : reviewedSha(ctx.reviewed, areaName, repo)
    if (marked && tryGit(dir, ['merge-base', '--is-ancestor', marked, prod]) !== null) {
      base = marked
      origin = `marca Docs-Reviewed ${marked}`
    } else {
      const date = ctx.since ?? entry?.date
      if (!date) { console.log(`\n  ⚠ ${repo}: sin punto de partida; pasar --since=AAAA-MM-DD`); continue }
      base = tryGit(dir, ['rev-list', '-1', '--first-parent', `--before=${date} 00:00`, prod])
      origin = `producción al ${date}`
      if (!base) { console.log(`\n  ⚠ ${repo}: ${prod} no tiene historia anterior a ${date}; pasar otro --since`); continue }
    }

    const live = log(dir, `${base}..${prod}`, paths)
    const pending = dev && tryGit(dir, ['rev-parse', dev]) ? log(dir, `${prod}...${dev}`, paths, ['--cherry-pick', '--right-only']) : []
    console.log(`\n  ${repo} · ${prod}@${head} · desde ${origin}`)
    console.log(`  EN PRODUCCIÓN, por revisar: ${live.length}`)
    if (!ctx.summary) printCommits(live, ctx.all)
    if (dev) {
      console.log(`  TODAVÍA NO en producción (${dev}), no se anuncia: ${pending.length}`)
      if (!ctx.summary) printCommits(pending, ctx.all)
    }
    console.log(`  marca para el commit →  Docs-Reviewed: ${areaName} ${repo}@${head}`)
  }
}

function main(argv) {
  const areas = argv.filter(a => !a.startsWith('--'))
  const unknown = areas.filter(a => !AREAS[a])
  const badFlag = argv.find(a => a.startsWith('--') && a !== '--all' && !/^--since=\d{4}-\d{2}-\d{2}$/.test(a))
  if (unknown.length || badFlag) {
    console.error(unknown.length ? `Área desconocida: ${unknown.join(', ')}. Áreas: ${Object.keys(AREAS).join(', ')}` : `Argumento inválido: ${badFlag}`)
    process.exit(2)
  }
  if (tryGit(ROOT, ['fetch', '--quiet', 'origin']) === null) console.log('⚠ documentation: falló git fetch; el changelog leído puede estar atrasado')
  const ctx = {
    entries: parseChangelog(git(ROOT, ['show', 'origin/main:en/changelog.mdx'])),
    reviewed: lines(git(ROOT, ['log', 'origin/main', '--format=%(trailers:key=Docs-Reviewed,valueonly)'])).filter(Boolean),
    reposDir: path.resolve(process.env.FIRE_REPOS_DIR || path.join(ROOT, '..')),
    since: argv.find(a => a.startsWith('--since='))?.slice(8) ?? null,
    all: argv.includes('--all'),
    summary: areas.length === 0,
    fetched: new Set(),
  }
  for (const name of areas.length ? areas : Object.keys(AREAS)) report(name, ctx)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2))
