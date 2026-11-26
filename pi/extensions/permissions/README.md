# Permissions

Confirma escrituras críticas del sistema. `/full-access` omite esa confirmación:

```text
/full-access on
/full-access off
/full-access on --save
/full-access status
```

Sin `--save`, el cambio dura solo la sesión. El valor guardado queda en `~/.pi/agent/permissions.json` con `fullAccess: true|false`.

No es un sandbox: detecta patrones y rutas críticas. El desarrollo normal pasa directo.
