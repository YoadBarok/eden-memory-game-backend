import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { FamilyRepository } from '../database/family.repository';
import { FamilyRecord } from '../database/records';
import { hashCode } from './codes';

type FamilyRequest = Request & { family?: FamilyRecord };

const header = (request: Request, name: string) => {
  const value = request.header(name)?.trim();
  return value ? value : undefined;
};

/**
 * Viewers: `x-family-code` (or the family's photo-manager code in
 * `x-family-admin-code`). The family is then available via @CurrentFamily().
 */
@Injectable()
export class FamilyViewerGuard implements CanActivate {
  constructor(private readonly families: FamilyRepository) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<FamilyRequest>();
    const viewCode = header(request, 'x-family-code');
    const adminCode = header(request, 'x-family-admin-code');
    const family =
      (viewCode && (await this.families.findByViewCode(hashCode(viewCode)))) ||
      (adminCode && (await this.families.findByAdminCode(hashCode(adminCode))));
    if (!family) throw new UnauthorizedException('Wrong family code');
    request.family = family;
    return true;
  }
}

/** The family's photo manager: `x-family-admin-code`. */
@Injectable()
export class FamilyAdminGuard implements CanActivate {
  constructor(private readonly families: FamilyRepository) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<FamilyRequest>();
    const adminCode = header(request, 'x-family-admin-code');
    const family =
      adminCode && (await this.families.findByAdminCode(hashCode(adminCode)));
    if (!family) throw new UnauthorizedException('Wrong photo manager code');
    request.family = family;
    return true;
  }
}

/** The family a guard above found for this request. */
export const CurrentFamily = createParamDecorator(
  (_: unknown, context: ExecutionContext): FamilyRecord =>
    context.switchToHttp().getRequest<FamilyRequest>().family!,
);
