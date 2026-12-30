'use strict';

// Copies the shared web app into desktop/app so electron-builder packages it.
const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, '..', 'public');
const dst = path.join(__dirname, 'app');

fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });
console.log('Synced shared app into desktop/app');
