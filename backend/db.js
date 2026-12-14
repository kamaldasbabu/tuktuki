import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/lifelog'
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL idle client error:', err);
});
