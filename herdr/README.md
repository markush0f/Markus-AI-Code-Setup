# Herdr App: editor nativo y Terminal Browser

Instalación del mod original [ReidenXerx/herdr-editor](https://github.com/ReidenXerx/herdr-editor) para **editar código dentro de Herdr App**, sin Neovim ni un editor de terminal.

## Instalar

Con Herdr App abierto:

```sh
./herdr/install.sh
```

Requiere `herdr-app`, Git y Python 3 en el PATH, y curl si falta el navegador. Instala el editor y Terminal Browser. El código del editor queda fijado al commit `9a6190a0d256bd292071ad493e3301dbff9a4721`.

El instalador:

- Copia los mods originales **`editor`** y **`files-editor`**, tras validar ambos con `herdr-app check`.
- Ejecuta `install-browser.sh` para instalar Terminal Browser y su acción de paleta en Herdr App. Si un paso falla, se detiene; lo instalado anteriormente se conserva.
- Conecta el bloque **Files** del layout activo con `files-editor`. Si el layout es de Herdr, crea y activa una copia `<nombre>-editor`, sin cambiar el original.
- Añade los atajos del editor sin reemplazar ninguno que ya utilices. **Ctrl+S** guarda.
- Activa el botón Files mediante la API de Herdr, sin editar directamente su estado interno.
- Conserva copias de los archivos de configuración modificados en `~/.config/herdr-app/backups/code-setup-editor/<fecha>/`.
- Puede repetirse: no duplica los mods ni las copias de seguridad si la configuración no cambia. Si encuentra un mod con el mismo nombre y código diferente, se detiene sin sobrescribirlo.

Respeta `HERDR_APP_HOME`. Un layout sin un bloque Files estándar, o con un mod personalizado en él, requiere integración manual: el instalador no lo reemplaza a ciegas. Solo conecta el layout activo; otros layouts se conservan.

## Usar

1. Pulsa **Files**, arriba a la derecha.
2. Haz clic en un archivo: se abre en el **editor nativo**, al lado de la terminal.
3. Escribe normalmente y guarda con **Ctrl+S** o **Save**.

Los archivos se agrupan en pestañas dentro de un único panel de editor por pestaña de Herdr. Si el agente cambia un archivo mientras tienes una edición pendiente, el guardado se bloquea y puedes elegir **Reload** u **Overwrite**.

Funciones: resaltado de sintaxis, ajuste de líneas, formateo con las herramientas del proyecto, ir a línea y previsualización Markdown. Archivos remotos o mayores de **1 MiB** son de solo lectura. Cambiar el ajuste de líneas reinicia el historial de deshacer del archivo. Guarda antes de cerrar la pestaña o el panel de Herdr.

Los mods no usan la red. Leen archivos y ejecutan `wc` para conocer el tamaño. Solo ejecutan formateadores o un editor externo cuando lo solicitas. Instalar sí necesita acceso a GitHub. `files-editor` es una copia del Files original y no recibe automáticamente sus futuras mejoras.

## Recuperación

Las copias de seguridad conservan el contenido anterior de `keys.json` y del layout modificado. Para dejar de usar el editor, vuelve a un layout sin modificar o cambia el bloque Files de `files-editor` a `files` en tu layout personal. No borres los mods mientras haya archivos sin guardar. Este instalador no incluye desinstalación automática.

## Terminal Browser

Fuente: [zenbu-labs/terminal-browser](https://github.com/zenbu-labs/terminal-browser). Se instala también con `./herdr/install.sh`, o por separado con `./herdr/install-browser.sh`.

En la paleta de Herdr App busca **Terminal Browser: abrir a la derecha**. Abre el navegador original en un panel de terminal; el mod local añade únicamente esa acción, no un motor de navegador propio. El plugin original `herdr-plugin/` del proveedor es para Herdr TUI y no se instala en App.

Se reutiliza el navegador existente o se descarga y ejecuta `https://terminal-browser.sh/install`, sin el asistente interactivo (`TERMINAL_BROWSER_SKIP_SETUP=1`). El proveedor verifica su descarga con SHA-256; la versión publicada por ese instalador no está fijada aquí. La acción se guarda en `mods/code-setup-terminal-browser`, sin sustituir una copia personalizada ni tocar los atajos. Es para espacios locales; un espacio remoto necesita su propia instalación. Instalar no abre automáticamente el navegador.

## Otras herramientas: opcionales y separadas

Estas no se instalan al ejecutar `herdr/install.sh`:

| Herramienta | Instalador | Destino |
|---|---|---|
| TTT | `./herdr/install-ttt.sh` y `./herdr/open-ttt.sh [carpeta]` | Editor independiente en un panel de terminal |
| herdr-sidebar | `./herdr/install-sidebar.sh` | Plugin original para **Herdr TUI**, no Herdr App |

TTT instalado anteriormente se conserva, pero ya no es el editor integrado. No se cierra ni se borra automáticamente para evitar perder trabajo. Neovim y herdr-nvim no se instalan.

El navegador trae telemetría de uso y fallos activada; se puede desactivar con `terminal-browser config set telemetry.usage off` y `terminal-browser config set telemetry.crashReports off`.

## Pruebas

Sin red ni cambios en tu configuración:

```sh
python3 -m unittest discover -s herdr/tests -v
```

Se prueban preservación de atajos y mods personalizados, backups, layouts de Herdr frente a personales, repetición de la instalación, fallos de validación y cambios concurrentes de configuración, además de los instaladores opcionales.

Verificación real realizada en Herdr App 0.1.18: ambos mods pasan `herdr-app check`; el componente nativo guarda un archivo temporal y rechaza sobrescribir cambios externos. Los 11 tests del proveedor también pasan.
