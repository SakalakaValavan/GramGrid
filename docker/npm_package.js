// Writes the package.json that a version needs to be published as an npm package.
// node docker/npm_package.js versions/v3 3.0.0 SakalakaValavan/GramGrid
const fs = require('fs'), path = require('path');
const [folder, version, repository] = process.argv.slice(2);
fs.writeFileSync(path.join(folder, 'package.json'), JSON.stringify({
  name: `@${repository.split('/')[0].toLowerCase()}/gramgrid`,
  version,
  description: 'GramGrid: a simulated 1 kW solar microgrid for Sulur, Coimbatore. Open web/index.html.',
  repository: { type: 'git', url: `git+https://github.com/${repository}.git` },
  license: 'UNLICENSED',
  files: ['web', 'data_sheet', 'server.py', 'README.md']
}, null, 2) + '\n');
