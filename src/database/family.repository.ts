import { Injectable } from '@nestjs/common';
import { DatabaseService } from './database.service';
import { FamilyRecord } from './records';

type CodeHashes = { viewCodeHash: string; adminCodeHash: string };

const toRecord = ({ id, name, createdAt }: FamilyRecord): FamilyRecord => ({
  id,
  name,
  createdAt,
});

@Injectable()
export class FamilyRepository {
  constructor(private readonly database: DatabaseService) {}

  private get families() {
    return this.database.db.orm.public.Family;
  }

  async create(name: string, codes: CodeHashes): Promise<FamilyRecord> {
    return toRecord(await this.families.create({ name, ...codes }));
  }

  async findAll(): Promise<FamilyRecord[]> {
    const rows = await this.families.orderBy((f) => f.createdAt.asc()).all();
    return rows.map(toRecord);
  }

  async findById(id: string): Promise<FamilyRecord | null> {
    const row = await this.families.whereUnique({ id }).first();
    return row ? toRecord(row) : null;
  }

  async findByViewCode(viewCodeHash: string): Promise<FamilyRecord | null> {
    const row = await this.families.where({ viewCodeHash }).first();
    return row ? toRecord(row) : null;
  }

  async findByAdminCode(adminCodeHash: string): Promise<FamilyRecord | null> {
    const row = await this.families.where({ adminCodeHash }).first();
    return row ? toRecord(row) : null;
  }

  /** Replaces both codes; false if there's no such family. */
  async replaceCodes(id: string, codes: CodeHashes): Promise<boolean> {
    return (await this.families.where({ id }).updateAndCount(codes)) > 0;
  }
}
