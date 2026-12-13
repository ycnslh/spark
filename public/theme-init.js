(function () {
  let stored = null;
  try {
    stored = localStorage.getItem('spark-theme');
  } catch {
    /* Le stockage peut être bloqué : le thème système reste utilisé. */
  }
  const dark =
    stored === 'dark' ||
    (stored !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#050b10' : '#f1f8fb');
})();
