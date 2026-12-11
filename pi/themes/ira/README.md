# IRA for Pi

From the repository root, preview the palette and its code panels without changing saved settings:

```sh
pi --theme ./pi/themes/ira/ira.json --use-theme ira --extension ./pi/themes/ira/code-panel.ts
```

User messages use a muted violet background. The extension gives assistant responses a slate background and thinking a darker plum background. Code uses a graphite panel with a language label, without fences or a side border. Full-width rules mark user messages, thinking, replies, and file edits or writes. Native diffs, previews, syntax highlighting, thinking controls, and the stored conversation stay intact. The extension uses Pi 1.3.0's internal renderers; retest it after upgrading Pi.
