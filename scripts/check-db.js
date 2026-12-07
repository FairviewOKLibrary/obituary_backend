'use strict';
require('dotenv').config();

async function main() {
  const { sequelize } = require('../models');
  try {
    await sequelize.authenticate();
    const [rows] = await sequelize.query("SHOW SESSION STATUS LIKE 'Ssl_cipher'");
    const cipher = rows[0]?.Value;
    if (process.env.DB_SSL?.trim().toLowerCase() === 'true' && !cipher) {
      throw new Error('TLS was requested but no TLS cipher was negotiated');
    }
    console.log(`MySQL connection successful. TLS cipher: ${cipher || '(not encrypted)'}`);
  } finally {
    await sequelize.close();
  }
}
main().catch(error => {
  console.error('MySQL connection check failed:', error.message);
  process.exitCode = 1;
});
