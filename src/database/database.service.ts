import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Pool } from 'pg';
import type { Contract } from '../prisma/contract.js';
import contractJson from '../prisma/contract.json';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/**
 * Encrypted connections for every non-local database (Neon requires it),
 * like Prisma 5 did. An `sslmode` in the URL takes precedence.
 */
export const sslFor = (url: string): boolean | undefined => {
  const { hostname, searchParams } = new URL(url);
  if (searchParams.has('sslmode')) return undefined;
  return !LOCAL_HOSTS.includes(hostname);
};

/**
 * Prisma 8 client for our schema (see prisma/schema.prisma).
 *
 * Prisma 8 ships as ES modules only, while this app compiles to CommonJS,
 * so it's loaded with import() at startup instead of a static import.
 */
export const createDatabase = async (url: string) => {
  // One after the other: parallel imports trip up Jest's ESM loader.
  const { default: postgres } = await import('@prisma/orm-postgres/runtime');
  const { contractFromJson } = await import('@prisma/orm-postgres/static');
  // A fresh copy: under Jest's module sandbox the imported JSON object
  // fails Prisma's plain-object check (different realm).
  const contract = JSON.parse(JSON.stringify(contractJson));

  const pool = new Pool({ connectionString: url, ssl: sslFor(url) });
  const db = postgres({
    contract: contractFromJson<Contract>(contract),
    pg: pool,
  });
  const close = async () => {
    await db.close();
    if (!pool.ended) await pool.end();
  };
  return { db, close };
};

export type Database = Awaited<ReturnType<typeof createDatabase>>['db'];

/**
 * One shared client (and connection pool) for the whole app. It connects
 * on first use, and the pool is closed when the app shuts down.
 */
@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private connection?: Awaited<ReturnType<typeof createDatabase>>;

  async onModuleInit() {
    this.connection = await createDatabase(process.env.DATABASE_URL ?? '');
  }

  get db(): Database {
    if (!this.connection) throw new Error('Database used before app startup');
    return this.connection.db;
  }

  async onModuleDestroy() {
    await this.connection?.close();
  }
}
