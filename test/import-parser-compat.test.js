'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Excel import route uses body-parser.raw compatible with Express 4.16', () => {
  const source = fs.readFileSync(path.join(__dirname, '../routes/index.js'), 'utf8');
  assert.match(source, /const bodyParser=require\('body-parser'\)/);
  assert.match(source, /router\.post\('\/admin\/obituaries\/import',bodyParser\.raw\(/);
  assert.doesNotMatch(source, /express\.raw\(/);
  const packageJSON = require('../package.json');
  const lock = require('../package-lock.json');
  assert.equal(packageJSON.dependencies['body-parser'], '1.18.3');
  assert.equal(lock.packages[''].dependencies['body-parser'], '1.18.3');
  assert.equal(lock.packages['node_modules/body-parser'].version, '1.18.3');
});
