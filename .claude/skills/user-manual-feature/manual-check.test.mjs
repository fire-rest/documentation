import assert from 'node:assert/strict'
import { test } from 'node:test'

import { checkPage, findLines, matchBranchFiles, parsePage } from './manual-check.mjs'

const page = (images, extra = '') => `---
title: "Menu policies"
description: "x"
---

## One
<Frame>
  <img src="${images[0]}" alt="a" />
</Frame>

## Two
<AccordionGroup>
  <Accordion title="q">a</Accordion>
</AccordionGroup>
${images.slice(1).map(src => `<Frame><img src="${src}" /></Frame>`).join('\n')}
${extra}`

const A = '/images/manuals/backoffice/menu-policies/01-configuracion.png'
const B = '/images/manuals/backoffice/products/politica-listado.png'

const ctx = (over = {}) => ({
  imageExists: () => true,
  inNavigation: () => true,
  manifestOf: () => null,
  ...over,
})

test('parsePage cuenta secciones, capturas, acordeones e imágenes', () => {
  const parsed = parsePage(page([A, B]))
  assert.equal(parsed.title, 'Menu policies')
  assert.equal(parsed.sections, 2)
  assert.equal(parsed.frames, 2)
  assert.equal(parsed.accordions, 1)
  assert.deepEqual(parsed.images, [A, B])
})

test('findLines no distingue mayúsculas y da el número de línea', () => {
  assert.deepEqual(findLines('uno\nEl NCM del producto\ntres', 'ncm'), [{ line: 2, text: 'El NCM del producto' }])
})

test('una página pareja en los tres idiomas no tiene errores', () => {
  const parsed = parsePage(page([A, B]))
  const result = checkPage('backoffice/menu-policies', { en: parsed, es: parsed, pt: parsed }, ctx())
  assert.deepEqual(result.errors, [])
  assert.deepEqual(result.warnings, [])
  assert.deepEqual(result.cited, [A, B])
})

test('falta un idioma, falta en la navegación y la estructura difiere', () => {
  const en = parsePage(page([A, B]))
  const es = parsePage(page([A, B], '## Three'))
  const result = checkPage('backoffice/menu-policies', { en, es, pt: null }, ctx({ inNavigation: lang => lang !== 'es' }))
  assert.deepEqual(result.errors, [
    'es: la página no está en docs.json',
    'falta pt/manuals/backoffice/menu-policies.mdx',
    'secciones: no coinciden entre idiomas (en 2 · es 3)',
  ])
})

test('los idiomas citan imágenes distintas, o una que no existe', () => {
  const en = parsePage(page([A, B]))
  const es = parsePage(page([A]))
  const result = checkPage('p/s', { en, es, pt: en }, ctx({ imageExists: src => src !== B }))
  assert.ok(result.errors.includes('capturas: no coinciden entre idiomas (en 2 · es 1 · pt 2)'))
  assert.ok(result.errors.includes('imágenes distintas entre en y es: solo en politica-listado.png'))
  assert.ok(result.errors.includes(`imagen citada que no existe: ${B}`))
  // `pt` coincide con `en`: no debe salir un aviso de «otro orden» por culpa de `es`.
  assert.deepEqual(result.warnings, [])
})

test('con manifiesto avisa de la imagen sin script y de la captura que falló', () => {
  const parsed = parsePage(page([A, B]))
  const manifestOf = dir =>
    dir.endsWith('menu-policies')
      ? { shots: [{ file: '01-configuracion.png', status: 'failed', detail: 'Timeout', image: { dirty: false } }] }
      : { shots: [] }
  const result = checkPage('p/s', { en: parsed, es: parsed, pt: parsed }, ctx({ manifestOf }))
  assert.deepEqual(result.errors, [])
  assert.deepEqual(result.warnings, [
    `${A}: su captura falló en la última corrida (Timeout); la imagen es anterior`,
    `${B}: ningún script de capturas la produce (no está en el manifiesto)`,
  ])
})

test('de una rama solo cuentan manuales, imágenes y changelog que coinciden con un término', () => {
  const files = [
    'es/manuals/backoffice/menu-policies.mdx',
    'images/manuals/backoffice/menu-policies/03-niveles.png',
    'es/manuals/backoffice/products.mdx',
    'docs.json',
    'es/webhook-reference/menu-policies.mdx',
  ]
  assert.deepEqual(matchBranchFiles(files, ['Menu-Policies']), files.slice(0, 2))
})
