'use strict';
// Copies the shared app into mobile/www for Capacitor packaging.
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, '..', 'public');
const dst = path.join(__dirname, 'www');
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });
console.log('Synced shared app into mobile/www');
