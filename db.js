const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    // Agregar zona horaria de Colombia
    timezone: 'America/Bogota'
});

module.exports = pool;