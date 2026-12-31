'use strict';
const express = require('express');
const logger = require('morgan');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const router = require('./routes');
const { frontendOrigins } = require('./config/cors-origins');
const app = express();

app.disable('x-powered-by');
if (process.env.TRUST_PROXY === 'true') app.set('trust proxy', 1);
// Set CORS before rate limiting and cached routes, including error responses.
app.use(cors({ origin: frontendOrigins(), methods: ['GET', 'HEAD', 'OPTIONS'] }));
app.use(logger(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use((_req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  next();
});
app.use('/obituary', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 180,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Too many requests. Please try again shortly.' },
}));
app.use(router);
app.use((err,_req,res,_next)=>{ console.error('Obituary API error:',err.message); res.status(err.status||err.statusCode||500).json({message:err.status===413?'File too large.':'Obituary request could not be completed.'}); });
app.use((_req, res) => res.status(404).json({ message: 'Endpoint not found.' }));
app.use((error, _req, res, _next) => {
  const status = error.status && error.status >= 400 && error.status < 500 ? error.status : 500;
  if (status === 500) console.error('API error:', error);
  res.status(status).json({ message: status === 500 ? 'An unexpected error occurred.' : error.message });
});
module.exports = app;
