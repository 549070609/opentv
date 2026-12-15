const { readFileSync } = require('node:fs');
const { Arch } = require('electron-builder');

module.exports = ({ electronPlatformName, arch }) => {
  const expected = `${electronPlatformName}-${Arch[arch]}`;
  if (readFileSync('.media/platform', 'utf8').trim() !== expected) {
    throw new Error(`Build media on ${expected} before packaging`);
  }
};
