'use strict';

// Explicit allowlist for public browser clients. CORS is not authentication.
function frontendOrigins(env = process.env) {
  const fallback = env.NODE_ENV === 'production'
    ? 'https://obits.fairviewoklibrary.org'
    : 'https://obits.fairviewoklibrary.org,http://localhost:3000';
  return [...new Set((env.FRONTEND_ORIGIN || fallback).split(',').map(value => value.trim()).filter(Boolean))];
}
module.exports = { frontendOrigins };
