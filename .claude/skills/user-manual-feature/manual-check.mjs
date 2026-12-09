#!/usr/bin/env node
/**
 * Inventario y chequeo de los manuales de usuario. Solo lee; no escribe nada.
 *
 *   node .claude/skills/user-manual-feature/manual-check.mjs find "Menu policies" menu-policies NCM
 *   node .claude/skills/user-manual-feature/manual-check.mjs check                      # todos
 *   node .claude/skills/user-manual-feature/manual-check.mjs check backoffice/menu-policies
 *
 * `find` responde «¿qué hay ya escrito de esta pantalla?» antes de crear o editar una página:
 * busca cada término en los manuales de los tres idiomas, en la navegación, en el changelog y en
 * las carpetas de imágenes (con su manifiesto, si lo tienen).
 *
 * `check` responde «¿está entero?»: los tres idiomas, la misma estructura, las mismas imágenes,
 * cada imagen citada en disco, la página en la navegación y lo que diga el manifiesto de capturas.
 * Sale con código 1 si hay errores; los avisos no cambian el código de salida.
 *
 * Pruebas: node --test .claude/skills/user-manual-feature/manual-check.test.mjs
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const LANGS = ['en', 'es', 'pt']
const IMAGE_RE = /\/images\/manuals\/[A-Za-z0-9_\-./]+\.(?:png|jpe?g|gif|webp|svg)/g

// ─── Lectura de una página ───────────────────────────────────────────────────

/** Lo que se compara entre idiomas: título, secciones, capturas, acordeones e imágenes citadas. */
export function parsePage(text) {
  const front = text.match(/^---\n([\s\S]*?)\n---/)
  const title = front?.[1].match(/^title:\s*["']?(.*?)["']?\s*$/m)?.[1] ?? ''
  return {
    title,
    sections: (text.match(/^## /gm) ?? []).length,
    frames: (text.match(/<Frame[\s>]/g) ?? []).length,
    accordions: (text.match(/<Accordion[\s>]/g) ?? []).length,
    images: text.match(IMAGE_RE) ?? [],
  }
}

/** Líneas de un texto que contienen el término, sin distinguir mayúsculas. */
export function findLines(text, term) {
  const needle = term.toLowerCase()
  const hits = []
  text.split('\n').forEach((line, index) => {
    if (line.toLowerCase().includes(needle)) hits.push({ line: index + 1, text: line.trim().slice(0, 140) })
  })
  return hits
}

// ─── Chequeo de una página en sus tres idiomas ───────────────────────────────

/**
 * @param page   `grupo/slug`
 * @param byLang `{ en: parsePage(...) | null, es: …, pt: … }`
 * @param ctx    `{ imageExists(src), inNavigation(lang), manifestOf(dir) }`
 */
export function checkPage(page, byLang, ctx) {
  const errors = []
  const warnings = []
  const present = LANGS.filter(lang => byLang[lang])
  for (const lang of LANGS) {
    if (!byLang[lang]) errors.push(`falta ${lang}/manuals/${page}.mdx`)
    else if (!ctx.inNavigation(lang)) errors.push(`${lang}: la página no está en docs.json`)
  }

  for (const key of ['sections', 'frames', 'accordions']) {
    const counts = present.map(lang => `${lang} ${byLang[lang][key]}`)
    if (new Set(present.map(lang => byLang[lang][key])).size > 1) {
      const label = { sections: 'secciones', frames: 'capturas', accordions: 'acordeones' }[key]
      errors.push(`${label}: no coinciden entre idiomas (${counts.join(' · ')})`)
    }
  }

  // Las imágenes se comparten: los tres idiomas citan las mismas, en el mismo orden.
  const lists = present.map(lang => byLang[lang].images.join('\n'))
  if (new Set(lists).size > 1) {
    const base = byLang[present[0]].images
    for (const lang of present.slice(1)) {
      const other = byLang[lang].images
      // Este par coincide: el que difiere es otro idioma.
      if (other.join('\n') === base.join('\n')) continue
      const onlyBase = base.filter(src => !other.includes(src))
      const onlyOther = other.filter(src => !base.includes(src))
      if (onlyBase.length || onlyOther.length) {
        errors.push(
          `imágenes distintas entre ${present[0]} y ${lang}: ` +
            [...onlyBase.map(s => `solo ${present[0]} ${path.basename(s)}`), ...onlyOther.map(s => `solo ${lang} ${path.basename(s)}`)].join(', ')
        )
      } else {
        warnings.push(`mismas imágenes en otro orden entre ${present[0]} y ${lang}`)
      }
    }
  }

  const cited = [...new Set(present.flatMap(lang => byLang[lang].images))]
  for (const src of cited) {
    if (!ctx.imageExists(src)) {
      errors.push(`imagen citada que no existe: ${src}`)
      continue
    }
    const manifest = ctx.manifestOf(path.dirname(src))
    const shot = manifest?.shots?.find(s => s.file === path.basename(src))
    if (manifest && !shot) warnings.push(`${src}: ningún script de capturas la produce (no está en el manifiesto)`)
    if (shot?.status === 'failed') warnings.push(`${src}: su captura falló en la última corrida (${shot.detail}); la imagen es anterior`)
    if (shot?.image?.dirty) warnings.push(`${src}: capturada con cambios sin commit en el código`)
  }
  return { errors, warnings, cited }
}

// ─── Acceso al repositorio ───────────────────────────────────────────────────

function walk(dir, filter) {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return walk(full, filter)
    return filter(entry.name) ? [full] : []
  })
}

function loadRepo(root) {
  const pages = new Map() // 'grupo/slug' → { en: {text, parsed}, … }
  for (const lang of LANGS) {
    const base = path.join(root, lang, 'manuals')
    for (const file of walk(base, name => name.endsWith('.mdx'))) {
      const page = path.relative(base, file).replace(/\.mdx$/, '').split(path.sep).join('/')
      const text = fs.readFileSync(file, 'utf8')
      if (!pages.has(page)) pages.set(page, {})
      pages.get(page)[lang] = { text, parsed: parsePage(text) }
    }
  }
  const docsJson = fs.readFileSync(path.join(root, 'docs.json'), 'utf8')
  const manifests = new Map()
  const manifestOf = dirSrc => {
    if (!manifests.has(dirSrc)) {
      const file = path.join(root, dirSrc, 'manifest.json')
      let value = null
      try {
        if (fs.existsSync(file)) value = JSON.parse(fs.readFileSync(file, 'utf8'))
      } catch {
        value = null
      }
      manifests.set(dirSrc, value)
    }
    return manifests.get(dirSrc)
  }
  return { pages, docsJson, manifestOf }
}

function imageDirs(root) {
  const base = path.join(root, 'images', 'manuals')
  const dirs = new Set(walk(base, name => /\.(png|jpe?g|gif|webp|svg)$/.test(name)).map(f => path.dirname(f)))
  return [...dirs].sort().map(dir => ({
    dir,
    src: '/' + path.relative(root, dir).split(path.sep).join('/'),
    files: fs.readdirSync(dir).filter(name => /\.(png|jpe?g|gif|webp|svg)$/.test(name)),
  }))
}

// ─── find ────────────────────────────────────────────────────────────────────

/** Archivos que una rama cambia respecto de `main` y que coinciden con algún término. */
export function matchBranchFiles(files, terms) {
  const relevant = files.filter(f => /^(en|es|pt)\/manuals\/|^images\/manuals\/|^(en|es|pt)\/changelog\.mdx$/.test(f))
  return relevant.filter(f => terms.some(term => f.toLowerCase().includes(term.toLowerCase())))
}

/**
 * Ramas remotas sin fusionar que tocan la pantalla. Un manual puede estar escrito y no estar en
 * `main` todavía: sin esto, el inventario lo da por inexistente y se escribe dos veces.
 */
function liveBranches(root, terms) {
  const git = args => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  try {
    const branches = git(['branch', '-r', '--no-merged', 'origin/main', '--format=%(refname:short)|%(committerdate:short)'])
      .split('\n')
      .filter(line => line && !line.startsWith('origin/HEAD'))
    const found = []
    for (const line of branches) {
      const [branch, date] = line.split('|')
      const files = matchBranchFiles(git(['diff', '--name-only', `origin/main...${branch}`]).split('\n').filter(Boolean), terms)
      if (files.length > 0) found.push({ branch, date, files })
    }
    return found.sort((a, b) => b.date.localeCompare(a.date))
  } catch {
    return null
  }
}

function runFind(root, terms) {
  if (terms.length === 0) {
    console.error('Faltan los términos: el título de la pantalla en inglés, su ruta, su slug, textos de la interfaz.')
    return 1
  }
  const { pages, docsJson, manifestOf } = loadRepo(root)
  const found = []
  for (const [page, byLang] of pages) {
    const perTerm = terms.map(term => {
      const inPath = page.toLowerCase().includes(term.toLowerCase())
      const hits = LANGS.flatMap(lang => (byLang[lang] ? findLines(byLang[lang].text, term).map(h => ({ lang, ...h })) : []))
      return { term, inPath, hits }
    })
    const score = perTerm.reduce((sum, t) => sum + (t.inPath ? 1000 : 0) + t.hits.length, 0)
    if (score > 0) found.push({ page, byLang, perTerm, score })
  }
  found.sort((a, b) => b.score - a.score)

  console.log(`Manuales que mencionan: ${terms.map(t => `«${t}»`).join(', ')}\n`)
  if (found.length === 0) console.log('  Ninguna página de manual los menciona.\n')
  for (const { page, byLang, perTerm } of found) {
    const first = byLang.en ?? byLang.es ?? byLang.pt
    const langs = LANGS.map(lang => (byLang[lang] ? lang : `${lang}✗`)).join(' ')
    const byPath = perTerm.some(t => t.inPath)
    console.log(`${byPath ? '■' : '□'} manuals/${page} — «${first.parsed.title}» [${langs}] · ${first.parsed.sections} secciones · ${first.parsed.images.length} imágenes`)
    for (const { term, inPath, hits } of perTerm) {
      if (!inPath && hits.length === 0) continue
      console.log(`    «${term}»: ${inPath ? 'en la ruta de la página; ' : ''}${hits.length} líneas`)
      for (const hit of hits.filter(h => h.lang === (byLang.es ? 'es' : hits[0].lang)).slice(0, 3)) {
        console.log(`      ${hit.lang}:${hit.line}  ${hit.text}`)
      }
    }
  }
  console.log('\n■ = el término está en la ruta de la página (candidata a ser LA página de la pantalla)')
  console.log('□ = solo la menciona (candidata a solaparse: leerla antes de escribir)\n')

  console.log('Carpetas de imágenes:')
  let anyDir = false
  for (const { src, files } of imageDirs(root)) {
    const manifest = manifestOf(src)
    const haystack = `${src} ${manifest?.screen ?? ''} ${manifest?.route ?? ''}`.toLowerCase()
    if (!terms.some(term => haystack.includes(term.toLowerCase()))) continue
    anyDir = true
    const origin = manifest ? `manifiesto: ${manifest.script} · ${manifest.route}` : 'sin manifiesto (a mano o con un script anterior a la base común)'
    console.log(`  ${src} — ${files.length} imágenes · ${origin}`)
    console.log(`    ${files.join(', ')}`)
  }
  if (!anyDir) console.log('  Ninguna carpeta coincide.')

  console.log('\nRamas sin fusionar que tocan esos archivos (por nombre de archivo; `git fetch` antes):')
  const branches = liveBranches(root, terms)
  if (branches === null) console.log('  No se pudo leer git: revisar las ramas a mano.')
  else if (branches.length === 0) console.log('  Ninguna.')
  else {
    for (const { branch, date, files } of branches) {
      console.log(`  ${branch} (${date}) — ${files.length} archivos`)
      for (const file of files.slice(0, 8)) console.log(`    ${file}`)
      if (files.length > 8) console.log(`    … y ${files.length - 8} más`)
    }
  }

  console.log('\nNavegación (docs.json):')
  const nav = findLines(docsJson, 'manuals/').filter(h => terms.some(term => h.text.toLowerCase().includes(term.toLowerCase())))
  console.log(nav.length ? nav.map(h => `  docs.json:${h.line}  ${h.text}`).join('\n') : '  Ninguna entrada coincide.')

  console.log('\nChangelog:')
  let anyLog = false
  for (const lang of LANGS) {
    const file = path.join(root, lang, 'changelog.mdx')
    if (!fs.existsSync(file)) continue
    const text = fs.readFileSync(file, 'utf8')
    const hits = terms.flatMap(term => findLines(text, term))
    if (hits.length === 0) continue
    anyLog = true
    console.log(`  ${lang}/changelog.mdx: ${hits.length} líneas, la primera en la ${Math.min(...hits.map(h => h.line))}`)
  }
  if (!anyLog) console.log('  Sin menciones.')
  return 0
}

// ─── check ───────────────────────────────────────────────────────────────────

function runCheck(root, only) {
  const { pages, docsJson, manifestOf } = loadRepo(root)
  const ctx = page => ({
    imageExists: src => fs.existsSync(path.join(root, src)),
    inNavigation: lang => docsJson.includes(`"${lang}/manuals/${page}"`),
    manifestOf,
  })
  if (only && !pages.has(only)) {
    console.error(`No existe manuals/${only} en ningún idioma.`)
    return 1
  }

  let errorCount = 0
  let warningCount = 0
  const citedAnywhere = new Set()
  for (const [page, byLang] of [...pages].sort((a, b) => a[0].localeCompare(b[0]))) {
    const parsed = Object.fromEntries(LANGS.map(lang => [lang, byLang[lang]?.parsed ?? null]))
    const result = checkPage(page, parsed, ctx(page))
    result.cited.forEach(src => citedAnywhere.add(src))
    if (only && only !== page) continue
    errorCount += result.errors.length
    warningCount += result.warnings.length
    if (result.errors.length === 0 && result.warnings.length === 0) {
      if (only) console.log(`✓ manuals/${page} — tres idiomas, ${parsed.en.sections} secciones, ${result.cited.length} imágenes`)
      continue
    }
    console.log(`${result.errors.length ? '✗' : '!'} manuals/${page}`)
    for (const error of result.errors) console.log(`    error: ${error}`)
    for (const warning of result.warnings) console.log(`    aviso: ${warning}`)
  }

  // Una imagen que ninguna página cita: sobra, o el manual que la iba a usar no se escribió.
  const uncited = []
  for (const { src, files } of imageDirs(root)) {
    if (only && !src.endsWith(`/${only}`)) continue
    for (const file of files) if (!citedAnywhere.has(`${src}/${file}`)) uncited.push(`${src}/${file}`)
    const manifest = manifestOf(src)
    for (const shot of manifest?.shots ?? []) {
      if (shot.status === 'skipped' && !shot.image) {
        warningCount += 1
        console.log(`! ${src}/${shot.file}: captura omitida (${shot.detail}) — «${shot.state}»`)
      }
    }
  }
  if (uncited.length > 0) {
    warningCount += uncited.length
    console.log(`\n! ${uncited.length} imágenes que ningún manual cita${only ? '' : ' (las primeras 20)'}:`)
    for (const src of only ? uncited : uncited.slice(0, 20)) console.log(`    ${src}`)
  }

  console.log(`\n${errorCount} errores · ${warningCount} avisos${only ? '' : ` · ${pages.size} páginas`}`)
  return errorCount === 0 ? 0 : 1
}

// ─── Entrada ─────────────────────────────────────────────────────────────────

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const [command, ...rest] = process.argv.slice(2)
  const rootFlag = rest.indexOf('--root')
  const root = path.resolve(rootFlag !== -1 ? rest.splice(rootFlag, 2)[1] : process.cwd())
  if (!fs.existsSync(path.join(root, 'docs.json'))) {
    console.error(`${root} no es el repositorio de documentación (no tiene docs.json). Correr desde su raíz o pasar --root.`)
    process.exit(1)
  }
  if (command === 'find') process.exit(runFind(root, rest))
  if (command === 'check') process.exit(runCheck(root, rest[0]))
  console.error('Uso: manual-check.mjs find <término>… | check [grupo/slug]   [--root <repo>]')
  process.exit(1)
}
