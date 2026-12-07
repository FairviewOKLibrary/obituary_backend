'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { rootCertificates } = require('node:tls');
const { mysqlDialectOptions } = require('../config/db-security');

const tlsEnv = { DB_SSL: 'true', DATABASE_ADDRESS: 'mysql-internal' };
function fixture(t, content) {
  const dir = mkdtempSync(join(tmpdir(), 'obits-ca-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'ca.crt');
  writeFileSync(path, content);
  return path;
}

test('default blocks unverified public key retrieval and does not read CA', () => {
  assert.deepEqual(mysqlDialectOptions({ DB_SSL_CA: '/missing' }), { allowPublicKeyRetrieval: false });
});
test('unverified RSA retrieval requires explicit opt-in', () => {
  assert.deepEqual(mysqlDialectOptions({ DB_ALLOW_PUBLIC_KEY_RETRIEVAL: 'true' }), { allowPublicKeyRetrieval: true });
});
test('TLS validates CA and hostname and overrides unverified retrieval', t => {
  const path = fixture(t, rootCertificates[0]);
  const options = mysqlDialectOptions({ ...tlsEnv, DB_SSL_CA: path, DB_ALLOW_PUBLIC_KEY_RETRIEVAL: 'true' });
  assert.equal(options.allowPublicKeyRetrieval, false);
  assert.equal(options.ssl.rejectUnauthorized, true);
  assert.equal(options.ssl.verifyIdentity, true);
  assert.equal(options.ssl.ca.toString(), rootCertificates[0]);
});
test('TLS rejects missing hostname rather than defaulting to localhost', () => {
  assert.throws(() => mysqlDialectOptions({ DB_SSL: 'true' }), /DATABASE_ADDRESS/);
});
test('TLS requires a readable CA file', () => {
  assert.throws(() => mysqlDialectOptions(tlsEnv), /DB_SSL_CA/);
  assert.throws(() => mysqlDialectOptions({ ...tlsEnv, DB_SSL_CA: '/missing-obits-ca' }), /Cannot read DB_SSL_CA/);
});
test('TLS rejects invalid CA content', t => {
  const path = fixture(t, 'not a certificate');
  assert.throws(() => mysqlDialectOptions({ ...tlsEnv, DB_SSL_CA: path }), /PEM/);
});
test('invalid boolean values are rejected', () => {
  assert.throws(() => mysqlDialectOptions({ DB_SSL: 'yes' }), /DB_SSL must/);
  assert.throws(() => mysqlDialectOptions({ DB_ALLOW_PUBLIC_KEY_RETRIEVAL: '1' }), /DB_ALLOW_PUBLIC_KEY_RETRIEVAL must/);
});
