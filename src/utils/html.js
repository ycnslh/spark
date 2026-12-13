const HTML_ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(value) {
  if (value == null) return '';
  return String(value).replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}

function renderPage({ title, status = 200, bodyClass = '', body }) {
  return {
    status,
    html: `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <meta name="theme-color" content="#050b10">
  <title>${escapeHtml(title)}</title>
  <script src="/theme-init.js"></script>
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <link rel="stylesheet" href="/static.css">
</head>
<body class="${escapeHtml(bodyClass)}">
<a class="sr-only rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50" href="#main-content">Aller au contenu</a>
<main id="main-content" class="mx-auto flex min-h-svh w-full max-w-xl flex-col justify-center gap-6 px-5 py-10" tabindex="-1">
<div class="grid gap-4">
${body}
</div>
<a class="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground" href="/">Retour aux appareils</a>
</main>
</body>
</html>`,
  };
}

module.exports = { escapeHtml, renderPage };
