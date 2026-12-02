/* Exibe os instaladores disponíveis e prioriza o sistema detectado. */
(() => {
  const base = 'https://github.com/steamconnectalex-collab/shiqi-downloads/releases/latest/download/';
  const files = [['Windows', 'Shiqi-Setup.exe'], ['Linux', 'Shiqi.AppImage']];
  const platform = navigator.userAgent || '';
  if (/Linux|X11/i.test(platform) && !/Android/i.test(platform)) files.reverse();
  const actions = document.getElementById('b');
  files.forEach(([label, file]) => {
    const link = document.createElement('a');
    link.className = 'b';
    link.href = base + file;
    link.textContent = 'Baixar para ' + label;
    actions.append(link);
  });
})();
