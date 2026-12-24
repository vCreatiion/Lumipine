const run = fxCanvas(document.getElementById('c')), show = s => run.set(s.theme.fx, s.theme.accent, s.theme.anim === false);
api.get().then(show); api.onState(show);
