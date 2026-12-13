// Shared by the desktop preview server and the mobile editorial build only.
const scripts = ["n5-course.js", "n5-preview.js", "n5-first.js"];
const assets = [...scripts, "n5-first.css"];
function inject(html, desktop = false) {
  return html.replace('<script defer src="data/passages.js">',
    scripts.map(file => '<script defer src="data/'+file+'"></script>').join("") + '$&')
    .replace('</head>', '<link rel="stylesheet" href="data/n5-first.css" />' +
      (desktop ? '<link rel="stylesheet" href="data/n5-desktop.css" />' : '') + '\n  </head>');
}
module.exports = { assets, inject };
