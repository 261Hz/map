// Every script of the app can be read
const fs = require('node:fs'), { Script } = require('node:vm'); for (const f of fs.readdirSync(`${__dirname}/../src`).filter(f => f.endsWith('.js'))) new Script(fs.readFileSync(`${__dirname}/../src/${f}`, 'utf8'), { filename: f });
console.log('syntax: all files can be read');
