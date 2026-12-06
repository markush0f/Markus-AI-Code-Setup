# Permissions

Antes de una operación crítica, puedes bloquearla, permitirla una vez o dejar de confirmar operaciones durante la respuesta o la sesión. Para comandos de shell también puedes recordar el comando exacto o un prefijo. Escape bloquea la operación.

- **Sí, no preguntar más en esta respuesta**: autoriza esta operación y las siguientes que comprueba la extensión hasta que Pi termine, se aborte la respuesta o empiece a procesar otro mensaje tuyo.
- **Sí, no preguntar más en esta sesión**: autoriza esta operación y pausa los avisos por el resto de la sesión. La pausa no se guarda.

Las reglas guardadas solo aplican al mismo directorio y a la misma herramienta de shell. Los prefijos solo se ofrecen para comandos Bash de palabras literales: sin comillas, expansiones, redirecciones ni comandos encadenados. Por ejemplo, `sudo apt install` cubre `sudo apt install jq` pero no `sudo apt install jq && reboot`. Un comando exacto se guarda en texto plano; no guardes comandos que contengan secretos.

En `/permissions` puedes ver o revocar reglas guardadas. Si los avisos están pausados, elige **Volver a preguntar** para reactivarlos. La pausa solo afecta a esta extensión.

Las reglas se guardan en `~/.pi/agent/permissions.json` (o en `PI_CODING_AGENT_DIR`). Si el archivo contiene el antiguo campo `fullAccess`, se ignora sin perder las reglas. Sin interfaz, se bloquean las operaciones críticas que no estén autorizadas por una regla o una pausa activa.

No es un sandbox: detecta patrones y rutas críticas. El desarrollo normal pasa directo.
