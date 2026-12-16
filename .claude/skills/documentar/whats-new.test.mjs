import assert from 'node:assert/strict'
import { test } from 'node:test'

import { AREAS, REPOS, isInternal, lastEntryFor, parseChangelog, reviewedSha } from './whats-new.mjs'

const CHANGELOG = `---
title: Changelog
---
## 15 December 2026 — Brazil taxes

**For:** Integrations

Also mentions the KDS in passing.

## 4 November 2026 — KDS: kitchen lines

**For:** KDS · Backoffice

Text.

## 2 September 2026 — Older entry

See [Screens](/en/manuals/kds/screens).
`

test('lee fecha, título y público, también con CRLF', () => {
  const entries = parseChangelog(CHANGELOG.replace(/\n/g, '\r\n'))
  assert.deepEqual(entries.map(e => e.date), ['2026-12-15', '2026-11-04', '2026-09-02'])
  assert.equal(entries[1].audience, 'KDS · Backoffice')
})

test('una mención de paso no mueve el punto de partida', () => {
  assert.equal(lastEntryFor(parseChangelog(CHANGELOG), AREAS.kds.match).date, '2026-11-04')
})

test('una entrada vieja sin línea de público se reconoce por su cuerpo', () => {
  const old = parseChangelog(CHANGELOG).slice(2)
  assert.equal(lastEntryFor(old, AREAS.kds.match).date, '2026-09-02')
  assert.equal(lastEntryFor(old, AREAS.boh.match), null)
})

test('la marca es por área y por repo, y gana la más nueva', () => {
  const marks = ['boh XMART_BACKOFFICE@aaaaaaa', 'kds XMART_BACKOFFICE@bbbbbbb', 'kds XMART_BACKOFFICE@ccccccc', 'basura']
  assert.equal(reviewedSha(marks, 'kds', 'XMART_BACKOFFICE'), 'bbbbbbb')
  assert.equal(reviewedSha(marks, 'kds', 'fire-kds'), null)
})

test('feat, fix y mensajes sin prefijo se muestran; lo interno se cuenta aparte', () => {
  for (const s of ['feat(kds): x', 'fix: y', 'Pausa de pantalla', 'perf: z']) assert.equal(isInternal(s), false, s)
  for (const s of ['chore: x', 'test(kds): y', 'refactor!: z']) assert.equal(isInternal(s), true, s)
})

test('cada área apunta a repos con rama de producción definida', () => {
  for (const area of Object.values(AREAS)) for (const repo of Object.keys(area.repos)) assert.ok(REPOS[repo]?.prod, repo)
})
