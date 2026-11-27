# Pi → Antigravity

La configuración compartida vive en `.agents/`: contiene `mcp_config.json` y las skills adaptadas en `.agents/skills/`. Ponytail se descarga una sola vez, fijado al commit configurado, en `shared/vendor/ponytail/` (ignorado por Git); Pi carga ese paquete local y Antigravity referencia sus mismas skills. Pi descubre `.agents/skills` directamente y Antigravity las carga como personalizaciones del workspace.

Ejecuta:

```bash
./agy/install.sh
```

El instalador configura Antigravity en `~/.gemini/config/` sin tocar la configuración de Pi e instala RTK si falta:

- `skills.json` referencia `.agents/skills`, las skills personales de `~/.agents/skills` y Ponytail desde `shared/vendor/ponytail/skills`.
- `mcp_config.json` se genera desde `.agents/mcp_config.json`, la misma fuente que consume el instalador de Pi.
- RTK se instala desde el release oficial con verificación SHA-256 y se inicializa globalmente con su hook nativo de Antigravity.
- Ambos instaladores combinan los MCPs comunes con los servidores propios y hacen copia `.bak` cuando cambian un archivo existente.

La autenticación no se copia: Recraft puede pedir iniciar sesión por separado en Antigravity. Playwright descarga su servidor mediante `npx` al conectarse. Si tienes una lista estricta de comandos permitidos en Antigravity, autoriza `rtk` porque el hook reescribe comandos antes de evaluar permisos.

## Límites de compatibilidad

Ponytail queda fijado por commit y los dos agentes leen los mismos archivos, sin mantener copias. Terminal Browser se referencia desde su instalación compartida en `~/.agents/skills`. Las skills `pi-subagents` y `council-mode` dependen de herramientas exclusivas de Pi; Antigravity recibe adaptaciones seguras (`agent-delegation` y `advisor-council`) que usan sus funciones propias solo si están disponibles.

Las extensiones de Pi (preguntas, permisos, tema, plan/tareas, telemetría y adaptadores MCP) no se ejecutan en Antigravity: dependen de la API o la interfaz de Pi. Antigravity tiene sus propios mecanismos de MCP, permisos, planes y personalización; trasladarlos literalmente no es compatible. El tema visual de Pi solo afecta a su TUI.

Consulta [descubrimiento de personalizaciones](https://antigravity.google/docs/customization-discovery/), [skills](https://antigravity.google/docs/skills/) y [MCP](https://antigravity.google/docs/mcp) para revisar qué cargó Antigravity.
