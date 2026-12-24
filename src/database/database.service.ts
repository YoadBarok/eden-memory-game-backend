import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Contract } from '../prisma/contract.js';
import contractJson from '../prisma/contract.json';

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
  return postgres({ contract: contractFromJson<Contract>(contract), url });
};

export type Database = Awaited<ReturnType<typeof createDatabase>>;

/**
 * One shared client (and connection pool) for the whole app. It connects
 * on first use, and the pool is closed when the app shuts down.
 */
@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private client?: Database;

  async onModuleInit() {
    this.client = await createDatabase(process.env.DATABASE_URL ?? '');
  }

  get db(): Database {
    if (!this.client) throw new Error('Database used before app startup');
    return this.client;
  }

  async onModuleDestroy() {
    await this.client?.close();
  }
}
