---
name: user-manual-feature
description: Documentar un feature del backoffice en el manual de usuario (User manuals), en EN/ES/PT y con capturas de pantalla reales. Usar siempre que haya que explicar una pantalla a quien opera el negocio — antes de crear o editar cualquier archivo en en|es|pt/manuals/. Cubre el inventario de lo que ya existe (páginas, imágenes y ramas sin fusionar, con pregunta a la persona si se solapa), estructura del documento, capturas por script y su manifiesto, navegación y verificación.
---

# Documentar un feature en el manual de usuario

Un manual de usuario no describe botones: explica **qué problema resuelve la pantalla** y
**cuáles son los errores que cuestan plata**. Quien lo lee opera el negocio, no escribe código.

Referencia viva hecha con esta skill: `en|es|pt/manuals/backoffice/price-lists.mdx`.

## Qué pantallas llevan manual

**Toda pantalla que usa una persona del negocio tiene manual**, en una página propia o como
sección de otra. Las pantallas de detalle y edición van con su pantalla principal.

No llevan manual las pantallas internas del equipo FIRE (administración de la plataforma,
herramientas de diagnóstico). Cuando una pantalla queda sin manual a propósito, se dice en el
PR o en el issue, con el motivo: así la decisión se puede revisar.

Cuando sale una pantalla nueva o cambia lo que hace, su manual se escribe o actualiza en el
mismo trabajo, y el cambio se anuncia en el changelog con su público (ver `changelog-entry`).

## Antes de escribir: inventario de lo que ya existe

Este manual se escribió a mano, por varias personas y en varias ramas. Antes de crear o editar
una página hay que saber qué hay ya de esa pantalla; si no, se escribe una página sobre otra.

```bash
git fetch origin
node .claude/skills/user-manual-feature/manual-check.mjs find "<título EN de la pantalla>" <slug> "<texto de la interfaz>" <concepto>
```

Los términos son los nombres con los que alguien pudo haberla documentado: el título en inglés
como sale en el menú, el slug probable, la ruta en la app, dos o tres textos de la interfaz y el
concepto del negocio (por ejemplo `"Menu policies" menu-policies NCM`). La salida lista:

- **■ páginas con el término en su ruta:** candidatas a ser LA página de la pantalla;
- **□ páginas que solo lo mencionan:** candidatas a solaparse, con las líneas donde lo hacen;
- las carpetas de imágenes y si tienen manifiesto de capturas;
- **las ramas sin fusionar que tocan esos archivos:** un manual puede estar escrito y no estar
  en `main`. Si hay una, se lee su versión (`git show origin/<rama>:<archivo>`) y su PR antes de
  decidir, y el trabajo nuevo sale de esa rama o espera a que se fusione;
- la navegación y el changelog.

Con eso, y **leyendo las páginas que salieron**, el caso se clasifica en uno de cuatro:

| Caso | Señal | Qué se hace |
|---|---|---|
| **Manual nuevo** | Ninguna página ■ ni rama viva; las □ no explican la pantalla | Página nueva, con las 11 secciones |
| **Actualización** | Hay página ■ y lo que dice sigue siendo cierto | Se edita esa página: secciones nuevas donde corresponden, sin rehacer lo que ya está |
| **Contradicción** | Hay página ■ y afirma algo que el código ya no hace | Se corrige la afirmación y se anota en el PR qué cambió |
| **Solapamiento** | Otra página (□) ya explica el mismo concepto, o parte | Se decide con la persona dónde vive la explicación; la otra página enlaza, no repite |

### Preguntar antes de decidir

El inventario encuentra coincidencias de texto; no sabe si dos páginas hablan de lo mismo. Si
el caso no es evidente, **se le pregunta a la persona antes de escribir**, con el hallazgo
concreto y una recomendación:

> `products.mdx` ya explica NCM como la categoría fiscal del producto en Brasil
> (es:345), y `fiscal-configuration.mdx` lo define (es:26). Lo nuevo es exigir NCM desde
> Políticas de menú. ¿Es el mismo NCM y la política solo lo exige (entonces se enlaza a esas
> páginas), o es un dato distinto que hay que explicar aparte?

Se pregunta siempre que: hay más de una página ■; una página □ dedica una sección entera al
concepto; hay una rama viva de otra persona sobre la misma página; o lo que la página afirma y lo
que el código hace no coinciden y no está claro cuál es el error.

El resultado del inventario (caso, páginas afectadas, lo que se preguntó y la respuesta) va en
la descripción del PR.

### Contrastar una página existente con el código

En una actualización, cada afirmación de la página sobre el comportamiento se comprueba contra
el código de la pantalla en el repositorio de la app (o contra el briefing, si lo hay), leído sin
cambiar de rama (`git -C <repo de la app> show <rama>:<ruta>`). Lo que ya no es cierto se
corrige en los tres idiomas. Lo que no se puede comprobar se pregunta; no se deja ni se borra por
suposición.

## Antes de escribir: usá el producto

No se puede documentar bien algo que no se usó. Antes de la primera línea:

- Abrí la pantalla en el backoffice local y hacé el flujo completo.
- Si tenés acceso al repo de la app, leé el módulo. El *porqué* de cada decisión suele estar
  en los comentarios del código, y es lo que convierte una descripción en una explicación.
- Anotá tres cosas: qué problema del negocio resuelve, qué errores caros puede cometer alguien,
  y qué **no** hace todavía.

Si algo no lo entendés (tiempos de publicación, permisos, qué pasa con una integración),
**preguntá**. No lo deduzcas: una frase inventada en un manual se convierte en una promesa
comercial que alguien va a tener que sostener.

## Estructura que funciona

En este orden. Cada sección tiene un motivo:

1. **Frontmatter** — `title` y `description` de una frase, orientada al beneficio.
2. **Apertura con el problema del negocio**, no con el feature. *"El mismo producto puede
   costar distinto en el local, en delivery o dentro de un combo — y sostener eso a mano es
   donde se pierde dinero."*
3. **"Lo mínimo que hay que saber"** — 3 puntos en un `<Note>`, para quien no va a leer todo.
4. **El camino simple** — el 80 % de la gente no necesita más. Cerralo con un `<Tip>` que diga
   explícitamente *"si tu caso es este, ya terminaste"*.
5. **Las funcionalidades**, de menor a mayor complejidad.
6. **Recetas** — `<AccordionGroup>` con 4-6 casos reales de negocio, resueltos en 4-6 pasos.
   Es lo que la gente busca: nadie busca "listas conectadas", busca "cómo subo el delivery".
7. **Un ejemplo trabajado con números** en tabla, antes/después. Es lo que hace clic.
8. **"Errores que salen caros"** — un `<Warning>` por cada uno, con la consecuencia concreta.
9. **Glosario** en tabla — para que producto, marketing y soporte usen las mismas palabras.
10. **Preguntas frecuentes** en `<AccordionGroup>`, empezando por la que más se va a buscar.
11. **"Lo que viene"** — lo que todavía NO existe. Si no está escrito, alguien lo va a prometer.

## Redacción

- **Español LATAM estándar. Nada de voseo rioplatense.** Verificalo antes de cerrar:
  ```bash
  grep -noE "\b(tenés|podés|querés|elegí|acá|seguís|editá|guardá|mirá|poné|hacé|empezá|vos)\b" es/manuals/**/*.mdx
  ```
- Nombres de la interfaz **en negrita**, tal como aparecen en pantalla.
- Ejemplos con **datos reales** del entorno (productos y precios que existen), no inventados.
- Componentes: `<Note>` para lo que hay que saber, `<Tip>` para atajos, `<Warning>` para lo que
  sale caro, `<Info>` para el porqué, `<Frame>` para capturas, `<AccordionGroup>` para recetas y FAQ.

## Capturas de pantalla

Las capturas se generan con un **script Playwright reproducible** que vive en el repo de la app
(`XMART_BACKOFFICE`), no acá: cuando la pantalla cambie se vuelve a correr y las imágenes quedan
al día. Allá el método es el skill `.claude/skills/docs-screenshots`, sobre la base común
`scripts/docs/lib/capture-kit.ts`: no se copia un script viejo.

**Las capturas se piden, no se improvisan acá.** Lo que esta sesión le entrega a la sesión de la
app es la lista de lo que el texto necesita mostrar (estado y para qué sección); lo que recibe es
la tabla de capturas (archivo, estado, cómo se llega) y las imágenes en disco.

### El manifiesto de capturas

Cada carpeta de imágenes generada con la base común trae un `manifest.json` (Mintlify no lo
publica: está en `.mintignore`). Dice de qué pantalla y ruta son las imágenes, qué script las
produce, de qué datos dependen y, por captura, qué estado muestra, si salió bien, falló o se
omitió, y de qué commit del código es la imagen.

- Antes de describir una imagen, leer su `state` en el manifiesto y **abrir la imagen**.
- Una captura `skipped` es un estado que el ambiente no pudo mostrar: el texto no promete una
  imagen que no existe.
- **Un archivo que el manual ya cita conserva su nombre.** Si la pantalla cambió, la imagen se
  rehace con el mismo nombre; no se renumera, porque los tres idiomas y otras páginas la citan.
- Una carpeta sin manifiesto se capturó a mano o con un script anterior: sus imágenes valen,
  pero nadie sabe de qué código son. Si la pantalla cambió, se piden de nuevo.
- Una página puede citar imágenes de la carpeta de otra (Políticas de menú usa tres de
  `products/`). Antes de pedir que se rehaga o se borre una imagen, buscar quién más la cita.

Las imágenes salen a `images/manuals/{grupo}/{slug}/NN-nombre.png` **de este repo** (el script
recibe la ruta por `DOCS_REPO_PATH` o `--out`).

### Trampas que ya costaron tiempo

- **El listado sale vacío** si el navegador no tiene el contexto de cuenta: vive en
  `localStorage` y hay que sembrarlo con `addInitScript` **antes** de navegar.
- **No esperes `tbody tr`**: los esqueletos de carga también son filas y capturás placeholders
  grises. Esperá contenido real con `waitForFunction` sobre el texto de las filas.
- **Igualá las capturas que ya existen.** Mirá una previa (`images/manuals/backoffice/fiscal/`)
  y replicá tema **oscuro**, UI en **inglés**, `deviceScaleFactor: 2`, viewport 1600×1000.
  Las imágenes se **comparten entre los tres idiomas**: por eso tienen que verse iguales.
- **Si lo importante está arriba de la tabla** (una barra de acciones), capturá la página
  entera. Un `screenshot` del selector `table` la deja afuera.
- **Si el script modifica datos** para lograr la captura, descartalos al final.
- Puede hacer falta `npx playwright install chromium`.

### Después de generar: miralas

Abrí cada imagen y verificá que no sea un esqueleto, que la pantalla tenga datos y que se vea
lo que el texto dice que se ve. Una captura equivocada es peor que ninguna.

### Insertarlas

```mdx
<Frame>
  <img src="/images/manuals/{grupo}/{slug}/02-nombre.png" alt="Descripción" />
</Frame>
```

El `src` **nunca** se traduce — solo el `alt`. Y si la captura reemplaza a un bloque de texto
ASCII que mostraba lo mismo, borrá el ASCII: no dupliques.

## Los tres idiomas

Paridad total, es regla del repo (ver `AGENTS.md`). Escribí primero el idioma en el que pensás
mejor y traducí después, manteniendo:

- Misma estructura: mismas secciones, mismo orden, mismos componentes.
- Fórmulas, código y números **sin cambiar**.
- Un glosario de términos definido de antemano y consistente en todo el archivo.

Si delegás la traducción en subagentes, pediles el archivo **completo en una sola escritura**:
las escrituras parciales sucesivas fallan a mitad y dejan el archivo roto.

Verificá la paridad:

```bash
for l in es en pt; do f="$l/manuals/{grupo}/{slug}.mdx"; \
  echo "$l: $(grep -c '^## ' $f) secciones · $(grep -c '<Frame>' $f) capturas · $(grep -c '<Accordion ' $f) acordeones"; done
```

Los tres números tienen que coincidir en los tres idiomas.

## Navegación (`docs.json`)

Agregá la página al grupo correspondiente **en los tres bloques de idioma**.

> **No leas y reescribas el JSON** con `json.load` + `json.dump`: reformatea arrays que no
> tocaste y ensucia el diff con decenas de líneas. Hacé una inserción de texto quirúrgica.

```bash
git diff docs.json    # deben aparecer SOLO las líneas nuevas, una por idioma
python3 -c "import json;json.load(open('docs.json'))"
```

## Changelog

Todo manual nuevo se anuncia. Usá la skill **`changelog-entry`** — el formato dispara un correo
y tiene reglas de mecánica, no de estilo.

## Verificación final

Antes de decir que está listo:

```bash
# Las tres páginas responden
for l in en es pt; do
  echo "$(curl -s -L -o /dev/null -w '%{http_code}' "http://localhost:3002/$l/manuals/{grupo}/{slug}")  $l"
done
```

- [ ] `node .claude/skills/user-manual-feature/manual-check.mjs check {grupo}/{slug}` sin errores,
      y cada aviso leído (imagen sin script, captura omitida, imagen que nadie cita).
- [ ] El inventario y su caso (nuevo, actualización, contradicción, solapamiento) están en el PR.
- [ ] Las tres URLs responden 200.
- [ ] Paridad estructural entre idiomas (el conteo de arriba).
- [ ] Todas las imágenes referenciadas existen en disco.
- [ ] Los enlaces internos del changelog responden 200.
- [ ] Sin voseo en el español.
- [ ] El documento dice explícitamente lo que el feature **no** hace.
