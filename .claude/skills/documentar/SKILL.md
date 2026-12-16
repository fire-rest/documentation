---
name: documentar
description: Documentar de punta a punta lo nuevo de un área de Fire (KDS, BOH, POS, kiosco, ecommerce, Fire Agent, backoffice, integraciones). Usar cuando la persona dice "documenta KDS", "documenta lo nuevo", "ponte al día con la documentación de…" o "qué falta documentar desde el último changelog". Compara producción contra la última entrada del changelog, actualiza o crea los manuales en EN/ES/PT, saca las capturas, escribe el changelog y abre el PR. No fusiona el PR. Para una sola página o una sola entrada ya definida, usar user-manual-feature o changelog-entry.
---

# Documentar lo nuevo, de punta a punta

La persona dice qué área y esta skill hace el resto: **revisar → escribir → capturar → anunciar →
PR**. Es la que ordena el trabajo; el detalle de cada paso vive en otra skill, y se lee al llegar a él:

| Paso | Skill |
|---|---|
| Manuales, inventario y paridad de idiomas | `.claude/skills/user-manual-feature/SKILL.md` |
| Entrada del changelog | `.claude/skills/changelog-entry/SKILL.md` |
| Capturas del backoffice | `XMART_BACKOFFICE/.claude/skills/docs-screenshots/SKILL.md` (si el checkout está en otra rama: `git -C ../XMART_BACKOFFICE show origin/release/latam:<ruta>`) |

## Qué autoriza el pedido, y qué no

Pedir "documenta X" autoriza crear la rama, hacer commit, subirla y abrir el PR en este repo. No hace
falta volver a preguntar. **No autoriza:**

- **Fusionar el PR.** Al llegar a `main` sale un correo a todos los suscriptores.
- Escribir datos en staging para lograr una captura (`--allow-writes`).
- Abrir PR o hacer push en los repos de las apps. Un script de capturas nuevo se ofrece aparte.

Si la persona solo pregunta **qué falta** documentar, se hace el paso 1, se le responde y ahí termina.

Se pregunta solo lo que cambia el resultado y el código no responde, en una sola ronda y con una
recomendación.

## 1. Ver qué hay de nuevo

```bash
node .claude/skills/documentar/whats-new.mjs kds     # un área, con sus commits
node .claude/skills/documentar/whats-new.mjs         # sin área: solo los totales de todas
```

El script dice qué llegó a **producción** desde la última vez y, aparte, lo que todavía no llegó.

- **Solo se documenta lo que está en producción.** En XMART_BACKOFFICE es `release/latam`, no
  `develop` ni `main` (esa quedó vieja). En fire-kds, fire-boh y FIRE-POS es `main`. Lo pendiente se
  nombra en el PR y queda para la próxima.
- **Un `⚠ … SIN REVISAR` se informa.** Si falta clonar un repo, se le dice a la persona: no se da el
  área por revisada.
- **El punto de partida es aproximado cuando sale de una fecha.** Si esa última entrada trataba un
  tema puntual, lo demás del área puede venir de antes sin documentar. Se revisa la entrada anterior
  y se corre con `--since=AAAA-MM-DD`.
- Si la persona no dijo el área, se documentan las que tienen cambios visibles. Si son más de una, se
  le muestran los totales y se pregunta por cuál empezar.

**De commits a temas.** Los títulos de los commits no alcanzan. Se agrupan por lo que una persona
nota, y de cada tema se lee el código **en la rama de producción**, sin cambiar de rama el checkout:

```bash
git -C ../fire-kds show origin/main:<ruta>
git -C ../fire-kds log -p <base>..origin/main -- <ruta>
```

| Tema | Qué cambia para la persona | Público | Página afectada | Captura |
|---|---|---|---|---|

Se descarta lo que nadie nota (rendimiento, migraciones, pruebas), lo que se agregó y se revirtió, lo
que está detrás de un flag apagado y las pantallas internas del equipo FIRE. Lo descartado a
propósito va en el PR con su motivo.

Para muchos commits, un subagente por repo arma el borrador de esta tabla. Sus afirmaciones se
comprueban contra el código antes de escribirlas: defaults, límites, nombres de campos y permisos.

**Después, el inventario** de `user-manual-feature` (`manual-check.mjs find …`) por cada tema, que
también muestra PR abiertos de otra persona sobre la misma página.

## 2. Pedir temprano lo que depende de la persona

Las capturas necesitan una sesión iniciada. Se pide **al empezar a escribir**, no al final, así el
texto avanza mientras tanto.

1. ¿Hay app arriba? `curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/auth/signin`
2. ¿Hay sesión? `~/.fire-docs/session.json`
3. Lo que falte se resuelve como dice el paso 4.

## 3. Escribir

Rama nueva desde `origin/main` actualizado: `docs/<área>-<mes>`. Si el checkout tiene cambios de la
persona, no se tocan ni se incluyen; si estorban, se trabaja en un worktree.

1. **Inglés primero**, según `user-manual-feature`. Actualizar la página que existe antes que crear una.
2. **Español y portugués** con la misma estructura. Los textos de la interfaz se copian del
   diccionario de cada idioma de la app, no se traducen a ojo. Si se delega, un subagente por idioma,
   con el inglés ya cerrado.
3. `docs.json` si hay páginas nuevas, en los tres idiomas.

Lo que no se pudo comprobar no se escribe como un hecho.

## 4. Capturas

**Pantallas del backoffice.** Se sigue `docs-screenshots`. Esa skill deja que la persona levante la
app; cuando el pedido es documentar de punta a punta y no hay app arriba, se levanta aquí, en un
worktree temporal sobre producción:

```bash
cd ../XMART_BACKOFFICE && git fetch origin
git worktree add --detach ../XMART_BACKOFFICE-docs origin/release/latam
cp .env.local ../XMART_BACKOFFICE-docs/ && cd ../XMART_BACKOFFICE-docs
grep NEXT_PUBLIC_ENVIRONMENT .env.local        # tiene que decir staging; si no, parar
pnpm install --frozen-lockfile --ignore-scripts
npx next dev --turbopack -p 3010               # en segundo plano
DOCS_APP_URL=http://localhost:3010 npx tsx scripts/docs/docs-login-session.ts
```

El último comando abre un navegador y **la persona inicia sesión a mano**. Nunca se escribe una clave,
ni se prueba con usuarios que aparezcan en scripts viejos.

Se corre el script de la pantalla, con `--only=` si cambiaron pocas. Después **se abre cada imagen**:
datos reales, sin esqueletos de carga, sin datos de clientes y mostrando lo que el texto dice.

**Pantallas fuera del backoffice** (cocina de fire-kds, POS, kiosco). La base común no las cubre y
piden un dispositivo emparejado. Si no hay forma de capturarlas, el texto sale sin imagen y el PR
lista cuáles faltan. Una imagen vieja que ya no coincide con la pantalla se quita o se marca en el PR.

## 5. Anunciar

Una entrada según `changelog-entry`, en los tres idiomas y en el mismo commit que los manuales.

**Un PR lleva una sola entrada**: el correo sale solo con la primera `## ` del archivo, y una segunda
entrada se publicaría sin avisar a nadie. Dos áreas van en una entrada conjunta o en dos PR.

## 6. Verificar

```bash
node .claude/skills/user-manual-feature/manual-check.mjs check <grupo>/<slug>     # cada página tocada
python -c "import json;json.load(open('docs.json',encoding='utf8'))"
DRY_RUN=true DOCS_BASE_URL=https://docs.fire.rest node .github/scripts/send-changelog-email.mjs
mint dev --port 3002                                                             # en segundo plano
```

Con `mint dev` arriba, cada página tocada responde 200 en los tres idiomas y los enlaces con `#ancla`
existen en la página de destino. `mint broken-links` marca casi todo el repo: no sirve para decidir.

## 7. Commit y PR

Se agregan los archivos por nombre, nunca `git add -A`. El commit termina con **una marca por cada
repo revisado**, tal como la imprimió el script; la próxima corrida arranca exactamente ahí:

```
docs(kds): <resumen> (en/es/pt)

Docs-Reviewed: kds fire-kds@5a36505caf
Docs-Reviewed: kds XMART_BACKOFFICE@cfd3b03472
```

Las marcas van juntas en el último bloque, con los `Co-Authored-By`, sin líneas vacías entre medio. Si
quedó algo del área sin documentar, la marca **no se pone**: escondería lo que falta.

Antes de subir, `git fetch` y `git merge origin/main`. El choque habitual es el changelog: se
conservan las dos entradas y **la nueva queda primera**.

El PR va contra `main` y dice:

- qué se revisó: repos, rama, desde dónde y hasta qué commit;
- manuales nuevos, actualizados y afirmaciones corregidas, con el resultado del inventario;
- capturas nuevas y las que faltan;
- lo que queda sin manual a propósito y lo que aún no llegó a producción;
- que al fusionar sale el correo.

## 8. Limpiar y cerrar

- Detener los servidores que se levantaron. En Windows, detener la tarea deja vivo al proceso hijo: se
  busca por puerto, se confirma que es el propio y se termina.
- Quitar el worktree temporal **solo** si no tiene cambios sin subir. Si ahí quedó un script de
  capturas nuevo o modificado, primero se ofrece su PR contra `develop` de XMART_BACKOFFICE.

Al terminar, la persona recibe el enlace del PR, qué se documentó, qué falta y por qué.

## Trampas que ya costaron tiempo

| Trampa | Qué pasa |
|---|---|
| Tomar `develop` del backoffice como producción | Se anuncia algo que nadie tiene todavía |
| Enlazar `node_modules` desde otro checkout | Turbopack lo rechaza; hay que instalar en el worktree |
| Rutas como `/kds/admin` u `origin/x:ruta` en Git Bash | Las convierte en rutas de Windows: anteponer `MSYS_NO_PATHCONV=1` |
| La sesión recuerda otra cuenta | La pantalla sale con un error de permisos; la base común fija Sandbox Brasil |
| Traducir antes de cerrar el inglés | Cada corrección se hace tres veces |
