# Ladybird

Instala la versión oficial más reciente de Ladybird para Ubuntu 24.04 (incluido Pop!_OS 24.04) y activa la barra de marcadores:

```bash
./ladybird/install.sh
```

Requiere `curl`, Python 3, `sudo` y una arquitectura x86-64 o ARM64. El instalador obtiene la descarga del manifiesto oficial, comprueba su SHA-256 antes de instalar y pide autorización de administrador mediante `sudo`.

La configuración activa la barra y añade los marcadores versionados en `Bookmarks.json`, sin duplicar los que ya existan. Conserva el resto de tus ajustes y marcadores; antes de modificar un archivo existente crea una copia `.bak`. Cierra Ladybird antes de ejecutar el instalador.

**Aviso de privacidad:** `Bookmarks.json` contiene los 93 enlaces de tu barra de Chrome, incluidos enlaces potencialmente privados. No publiques ni compartas este repositorio sin revisar primero ese archivo.
