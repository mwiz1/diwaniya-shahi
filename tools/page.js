// يبني صفحة index.html لكل لعبة على الإطار المشترك: node tools/page.js <id> "<العنوان>" file1.js file2.js ...
const fs = require('fs');
const path = require('path');
const [id, title, ...files] = process.argv.slice(2);
const V = Date.now() % 100000;
const dir = path.join(__dirname, '..', 'games', id);
const css = fs.existsSync(path.join(dir, id + '.css')) ? `\n  <link rel="stylesheet" href="${id}.css?v=${V}">` : '';
const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${title} — ديوانية شاهي</title>
  <meta name="theme-color" content="#140906">
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🫖</text></svg>">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Aref+Ruqaa:wght@700&family=IBM+Plex+Mono:wght@500&family=IBM+Plex+Sans+Arabic:wght@400;500;700&family=Lalezar&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="../../assets/base.css?v=4">
  <link rel="stylesheet" href="../../assets/faces.css?v=2">
  <link rel="stylesheet" href="../../core/party.css?v=${V}">${css}
</head>
<body>
  <script>
    // مكتبة الاتصال (PeerJS 1.5.4) محفوظة داخل الموقع. إذا انقطع تحميلها نعيد المحاولة ٣ مرات
    window.loadPeer = function (n) {
      var s = document.createElement('script');
      s.src = '../../core/vendor/peerjs.min.js?v=154' + (n ? '&retry=' + n : '');
      s.integrity = 'sha384-nlUQ8ZqCbvStErob+biJNzSgltf6urV3VGqhfIfzhmg9RXmpeRm76ELw0pYnKlTR';
      s.onerror = function () { if (n < 3) setTimeout(function () { window.loadPeer(n + 1); }, 1200 * (n + 1)); };
      document.head.appendChild(s);
    };
    window.loadPeer(0);
  </script>
  <script src="../../assets/faces.js?v=2"></script>
  <script src="../../core/base.js?v=${V}"></script>
  <script src="../../core/net.js?v=${V}"></script>
  <script src="../../core/party.js?v=${V}"></script>
  <script src="../../core/cards.js?v=${V}"></script>
${files.map((f) => `  <script src="${f}?v=${V}"></script>`).join('\n')}
</body>
</html>
`;
fs.writeFileSync(path.join(dir, 'index.html'), html);
console.log('wrote', id);
