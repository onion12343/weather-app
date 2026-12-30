'use strict';

const { contextBridge } = require('electron');
const fs = require('fs');
const path = require('path');

let defaultServer = '';
try {
  const configPath = appIsPackaged()
    ? path.join(process.resourcesPath, 'config.json')
    : path.join(__dirname, 'config.json');
  const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  defaultServer = typeof cfg.server === 'string' ? cfg.server.trim().replace(/\/+$/, '') : '';
} catch { /* no config file */ }

function appIsPackaged() {
  return typeof process.resourcesPath === 'string' && process.resourcesPath.includes('resources');
}

contextBridge.exposeInMainWorld('weatherDesktop', { defaultServer });
