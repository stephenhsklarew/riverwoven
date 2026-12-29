// Writes dist/simriver.html: the whole game in one file, for sending or
// opening without a web server. The hosted site uses index.html as it is.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const dataUrl = (file, type) => 'data:' + type + ';base64,' + fs.readFileSync(path.join(root, file)).toString('base64');
const bundledLicenses = ['fonts/geist-OFL.txt', 'fonts/source-serif-4-OFL.txt', 'js/vendor/markdown-it.LICENSE'].map(read).join('\n');
const css = read('style.css').replace(/url\("(fonts\/[\w-]+\.woff2)"\)/g, (match, file) => 'url("' + dataUrl(file, 'font/woff2') + '")');
let html = read('index.html');
const version = 'v' + JSON.parse(read('package.json')).version;
html = html.replace('data-local-version=""', 'data-local-version="' + version + '"');
html = html.replace('src="riverwoven-logo.svg"', () => 'src="' + dataUrl('riverwoven-logo.svg', 'image/svg+xml') + '"');
html = html.replace('href="icon.svg"', () => 'href="' + dataUrl('icon.svg', 'image/svg+xml') + '"');
html = html.replace(/<link rel="stylesheet" href="style.css">/, () => '<style>\n/*\n' + bundledLicenses + '*/\n' + css + '</style>');
html = html.replace(/<script src="(js\/[\w.\/-]+)"><\/script>/g, (match, file) => {
  const source = read(file).replace(/'(video\/[\w-]+\.(mp4|webp))'/g, (asset, f, kind) => "'" + dataUrl(f, kind === 'mp4' ? 'video/mp4' : 'image/webp') + "'").replace(/'(images\/(?:organisms|news)\/[\w-]+\.webp)'/g, (asset, photo) => "'" + dataUrl(photo, 'image/webp') + "'");
  return '<script>\n' + source.replace(/<\/script/g, '<\\/script') + '</script>';
});
html = html.replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]*>\n?/g, '');
const out = process.argv[2] || path.join(root, 'dist', 'simriver.html');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log('wrote', out, html.length, 'bytes');
