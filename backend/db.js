import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;
// Return PostgreSQL DATE columns (OID 1082) as raw 'YYYY-MM-DD' strings
// to prevent Node/pg from converting local midnight to UTC (which shifts dates -1 day in IST)

pg.types.setTypeParser(1082, (val) => val);
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/lifelog'
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL idle client error:', err);
});
