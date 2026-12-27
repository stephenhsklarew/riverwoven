// Writes dist/simriver.html: the whole game in one file, for sending or
// opening without a web server. The hosted site uses index.html as it is.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let html = read('index.html');
html = html.replace(/<link rel="stylesheet" href="style.css">/, () => '<style>\n' + read('style.css') + '</style>');
html = html.replace(/<script src="(js\/[\w.\/]+)"><\/script>/g, (m, f) => '<script>\n' + read(f).replace(/<\/script/g, '<\\/script') + '</script>');
html = html.replace(/<link rel="manifest"[^>]*>\n?/, '').replace(/<link rel="icon"[^>]*>\n?/, '');
const out = process.argv[2] || path.join(root, 'dist', 'simriver.html');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log('wrote', out, html.length, 'bytes');
