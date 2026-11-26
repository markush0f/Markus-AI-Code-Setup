# Questions

Local Pi package that replaces `@juicesharp/rpiv-ask-user-question`.

`/questions` opens the setting. It also accepts:

```text
/questions ask
/questions autonomous
/questions autonomous --save
/questions status
```

Without `--save`, the change lasts for the current session. The saved value is stored in `~/.pi/agent/questions.json`.

Autonomous mode does not open a dialog. If the model calls the tool, it is told to decide and continue. The same rule is added to the prompt. That steers the model away from asking in chat, but it is not an absolute guarantee.
