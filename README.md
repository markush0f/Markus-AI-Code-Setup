# Markus-AI-Code-Setup

## Instalar la configuración de Pi

Desde la raíz de este repositorio, ejecuta un único script:

```bash
bash pi/install.sh
```

Requiere `pi`, Node.js 22.19 o superior (con `npx`), `git` y conexión a Internet.
Instala RTK con su hook global, CodeGraph (binario + MCP), las extensiones de Pi (incluido Ponytail, Caveman, preguntas y permisos con `/permissions`), los MCPs de `.agents/mcp_config.json` y el tema Markus Minimal. Ponytail y Caveman se descargan a sus commits fijados en `shared/vendor/` y se comparten también con Antigravity. Desactiva la copia anterior `intermediate-permissions.ts` para no duplicar la política.
Usa la configuración personal de Pi (`~/.pi/agent`, o `PI_CODING_AGENT_DIR` si está definido), conserva los ajustes existentes y crea una copia de seguridad antes de cambiar el tema. Si un paso falla, se detiene; lo ya instalado no se revierte. Puedes volver a ejecutarlo.

Después, abre `pi` o ejecuta `/reload`. Conserva este repositorio en su ubicación: el plugin local de preguntas se carga desde aquí. Las claves de proveedores y servicios se configuran aparte; el script no descarga herramientas que solo aparecen como recomendaciones en la tabla inferior ni los navegadores de Playwright.

Pruebas del instalador, sin descargar paquetes ni modificar tu configuración personal:

```bash
node --test pi/tests/*.test.mjs
```

## Tema alternativo para Pi: IRA

[IRA](pi/themes/ira/README.md) es un tema oscuro con acentos violetas, separadores de sección y paneles de código sin borde. Puedes probarlo sin cambiar el tema predeterminado del instalador:

```bash
pi --theme ./pi/themes/ira/ira.json --use-theme ira --extension ./pi/themes/ira/code-panel.ts
```

## SSH MCP para Pi y Antigravity

Ambos agentes reciben `ssh-mcp@2.30.0` desde `.agents/mcp_config.json`; `npx` lo descarga al conectar. Usa `--hostKeyMode=strict`: solo acepta hosts cuya clave esté fijada mediante `trustedHostKey`. Sin configuración local, permite descubrir herramientas pero rechaza operaciones remotas.

En Linux, crea `~/.config/ssh-mcp/config.toml` (o `$XDG_CONFIG_HOME/ssh-mcp/config.toml`) con los hosts autorizados. Ejemplo inicial de solo lectura; sustituye alias y huella por valores reales verificados por un canal de confianza:

```toml
[defaults]
defaultProfile = "servidor"
approvalMode = "ask-all"

[[profiles]]
name = "servidor"
sshConfigHost = "alias-en-tu-ssh-config"
auth = "agent"
group = "prod"
role = "viewer"
readOnly = true
trustedHostKey = "SHA256:HUELLA_VERIFICADA"
```

Protege el directorio con `chmod 700 ~/.config/ssh-mcp` y el archivo con `chmod 600 ~/.config/ssh-mcp/config.toml` (adapta ambas rutas si usas `XDG_CONFIG_HOME`). Inicia los agentes con acceso a tu agente SSH (`SSH_AUTH_SOCK`). No guardes contraseñas ni claves privadas en este repositorio, no uses una cuenta root y no actives aprobación `auto` en producción. `ask-all` requiere soporte MCP de elicitation; si el cliente no lo soporta, rechaza la operación, no la autoriza automáticamente.

Tras instalar, ejecuta `/reload` en Pi y recarga los servidores MCP en Antigravity. Los perfiles y credenciales permanecen locales; el instalador no importa hosts ni modifica `~/.ssh/config`. [Configuración y políticas oficiales](https://github.com/tufantunc/ssh-mcp#configuration).

## Instalar Ladybird

En Ubuntu 24.04 o Pop!_OS 24.04:

```bash
./ladybird/install.sh
```

Instala la versión oficial verificada, activa la barra e importa los marcadores guardados en `ladybird/Bookmarks.json`. El archivo contiene enlaces personales; revisa el aviso de privacidad antes de compartir el repositorio. [Detalles](ladybird/README.md).

## Compartir Pi con Antigravity

```bash
./agy/install.sh
```

Configura RTK con su hook global y Antigravity desde las mismas fuentes `.agents/` que consume Pi para skills y MCPs. Las extensiones y el tema de Pi no son compatibles con Antigravity; [detalles y límites](agy/README.md).

## Instalar Herdr App

Con la aplicación abierta:

```bash
./herdr/install.sh
```

Instala el editor nativo, Terminal Browser, GitView y Usage Limits para **Herdr App**. Files abre archivos editables y **Ctrl+S** guarda. Requiere `herdr-app`, Git y Python 3, y curl si faltan descargas.

[Detalles y herramientas opcionales](herdr/README.md). Este comando es para **Herdr App**, no para Herdr TUI.

## Herramientas recomendadas

| Herramienta | Uso principal | Configuración recomendada | Cuándo usarla | Link |
|---|---|---|---|---|
| Serena | Navegación y edición semántica del código | Solo language servers necesarios por proyecto | Siempre | https://github.com/oraios/serena |
| RTK | Reducir output de terminal enviado al agente | Global + hooks del agente | Siempre, especialmente tests/builds/logs | https://github.com/rtk-ai/rtk |
| Ponytail | Evitar overengineering y código innecesario | `full` | Siempre | https://github.com/DietrichGebert/ponytail |
| Caveman | Reducir respuestas y contexto verbal innecesario | `full` | Siempre | https://github.com/JuliusBrussee/caveman |
| Impeccable | Mejorar diseño, UX/UI, responsive, accesibilidad, jerarquía visual y evitar patrones genéricos de IA | Skill del proyecto + contexto de producto/diseño | Frontend, interfaces, dashboards, landing pages y componentes UI | https://github.com/pbakaus/impeccable |
| Context7 | Obtener documentación actualizada y específica de librerías, frameworks y APIs | Global, preferiblemente bajo demanda | Cuando el agente necesite documentación externa o APIs actuales | https://github.com/upstash/context7 |
| CodeGraph | Grafo de llamadas y relaciones del repositorio | Opcional | Solo si Serena no cubre bien relaciones/arquitectura | https://github.com/Lordymine/codegraph |
