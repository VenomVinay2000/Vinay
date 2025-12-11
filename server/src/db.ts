import { Pool } from 'pg';
import dotenv from 'dotenv';
dotenv.config();

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,              // max 20 connections in the pool
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});
