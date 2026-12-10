// Copies the web build (../dist) into ./app so Electron packages exactly what the site serves.
const fs = require('fs');
const path = require('path');

const src = path.resolve(__dirname, '..', '..', 'dist');
const dest = path.resolve(__dirname, '..', 'app');
// Not referenced by the game; skipping it keeps the exe smaller.
const skip = new Set([path.join(src, 'assets', 'scene')]);

fs.rmSync(dest, { recursive: true, force: true });
fs.cpSync(src, dest, { recursive: true, filter: from => !skip.has(from) });
console.log('Copied game from', src, 'to', dest);
