'use strict';
const { Sequelize } = require('sequelize');
const environments = require('../config/config');
const { mysqlDialectOptions } = require('../config/db-security');
const environment = process.env.NODE_ENV || 'development';
const config = environments[environment] || environments.development;
const sequelize = new Sequelize(config.database, config.username, config.password, {
  host: config.host,
  port: config.port,
  dialect: 'mysql',
  dialectOptions: mysqlDialectOptions(),
  logging: false,
  pool: { max: 6, min: 0, acquire: 10000, idle: 10000 },
});
const { initModels } = require('./init-models');
const models = initModels(sequelize);
const ObituaryRecord=require('./obituaryRecord')(sequelize);
module.exports = { ...models, ObituaryRecord, sequelize, Sequelize };
