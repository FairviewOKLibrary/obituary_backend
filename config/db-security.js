'use strict';
const { readFileSync } = require('node:fs');
const { createSecureContext } = require('node:tls');

function flag(env, name) {
  const value = env[name]?.trim().toLowerCase();
  if (value === undefined || value === '' || value === 'false') return false;
  if (value === 'true') return true;
  throw new Error(`${name} must be true or false`);
}

// Called by the backend at runtime, not during dependency installation/build.
function mysqlDialectOptions(env = process.env) {
  const tls = flag(env, 'DB_SSL');
  const allowPublicKeyRetrieval = flag(env, 'DB_ALLOW_PUBLIC_KEY_RETRIEVAL');
  if (!tls) return { allowPublicKeyRetrieval };

  if (!env.DATABASE_ADDRESS?.trim()) {
    throw new Error('DATABASE_ADDRESS must be the MySQL hostname on its TLS certificate when DB_SSL=true');
  }
  const caPath = env.DB_SSL_CA?.trim();
  if (!caPath) throw new Error('DB_SSL_CA must point to the trusted MySQL CA certificate when DB_SSL=true');
  let ca;
  try {
    ca = readFileSync(caPath);
  } catch (error) {
    throw new Error(`Cannot read DB_SSL_CA certificate file (${error.code || 'read error'}). Check the runtime file mount.`, { cause: error });
  }
  if (!ca.toString('utf8').includes('-----BEGIN CERTIFICATE-----')) {
    throw new Error('DB_SSL_CA must contain a PEM CA certificate');
  }
  // Detect invalid PEM before opening a connection; do not fall back to plaintext.
  createSecureContext({ ca });
  return { allowPublicKeyRetrieval: false, ssl: { ca, rejectUnauthorized: true, verifyIdentity: true } };
}

module.exports = { mysqlDialectOptions };
