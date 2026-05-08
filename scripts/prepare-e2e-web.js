const fs = require('fs');
const path = require('path');

const indexPath = path.join(__dirname, '..', 'dist-e2e', 'index.html');
const html = fs.readFileSync(indexPath, 'utf8');
const patched = html.replace('<script src="/_expo/', '<script type="module" src="/_expo/');

if (patched === html) {
  throw new Error('Unable to find Expo web bundle script in dist-e2e/index.html');
}

fs.writeFileSync(indexPath, patched);
