#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/14c5e575a4dd916adc72996de26af2a77f527a12efed7cc7c13d60e74be33047/contract';
import endContract from '../../snapshots/14c5e575a4dd916adc72996de26af2a77f527a12efed7cc7c13d60e74be33047/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/d7ec1c4cdf2691c79cbe192b950b3df3145e631652239e35dc6902f0e91edc75/contract';
import startContract from '../../snapshots/d7ec1c4cdf2691c79cbe192b950b3df3145e631652239e35dc6902f0e91edc75/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, fn, primaryKey, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'Family',
        columns: [
          col('adminCodeHash', 'character(64)', {
            notNull: true,
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 64 } },
          }),
          col('createdAt', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('name', 'character varying(40)', {
            notNull: true,
            codecRef: { codecId: 'sql/varchar@1', typeParams: { length: 40 } },
          }),
          col('viewCodeHash', 'character(64)', {
            notNull: true,
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 64 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Family',
        index: 'Family_adminCodeHash_key',
        columns: ['adminCodeHash'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'Family',
        index: 'Family_viewCodeHash_key',
        columns: ['viewCodeHash'],
        extras: { unique: true },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
