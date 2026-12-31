'use strict';
const {DataTypes}=require('sequelize');
module.exports=sequelize=>sequelize.define('ObituaryRecord',{
 id:{type:DataTypes.INTEGER.UNSIGNED,primaryKey:true,autoIncrement:true},
 identity_key:{type:DataTypes.STRING(90),allowNull:false,unique:true},
 feed_identifier:{type:DataTypes.STRING(64),unique:true,allowNull:true},
 source_type:{type:DataTypes.STRING(32),allowNull:false,defaultValue:'manual'},
 funeral_home:{type:DataTypes.STRING(200),allowNull:true},
 funeral_home_city:{type:DataTypes.STRING(120),allowNull:true},
 funeral_home_state:{type:DataTypes.STRING(60),allowNull:true},
 person:{type:DataTypes.STRING(300),allowNull:false},
 first_name:{type:DataTypes.STRING(140)},middle_name:{type:DataTypes.STRING(140)},last_name:{type:DataTypes.STRING(140)},maiden_name:{type:DataTypes.STRING(140)},
 born:{type:DataTypes.STRING(100)},death:{type:DataTypes.STRING(100)},published_date:{type:DataTypes.STRING(100)},
 death_sort:{type:DataTypes.INTEGER.UNSIGNED,allowNull:true},
 text:{type:DataTypes.TEXT('long'),allowNull:true},
 submitter:{type:DataTypes.STRING(300)},location:{type:DataTypes.STRING(300)},thumbnail:{type:DataTypes.STRING(1400)},source_url:{type:DataTypes.STRING(1400)},
 active:{type:DataTypes.BOOLEAN,defaultValue:true},manually_edited:{type:DataTypes.BOOLEAN,defaultValue:false},
 last_seen_at:{type:DataTypes.DATE,allowNull:true},
},{tableName:'obituary_records',underscored:true,indexes:[{fields:['death_sort','id']},{fields:['person']},{fields:['source_type']}]});
