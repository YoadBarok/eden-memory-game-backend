import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { matchesSecret } from './secrets';

/**
 * Allows the request with `x-family-code` equal to FAMILY_CODE, or with the
 * admin token (so the photo manager can show the photos too).
 */
@Injectable()
export class FamilyCodeGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const familyCode = process.env.FAMILY_CODE;
    const adminToken = process.env.ADMIN_TOKEN;
    if (!familyCode && !adminToken) {
      throw new ForbiddenException('Family photos are not configured');
    }
    const request = context.switchToHttp().getRequest<Request>();
    const ok =
      (familyCode &&
        matchesSecret(request.header('x-family-code'), familyCode)) ||
      (adminToken &&
        matchesSecret(request.header('x-admin-token'), adminToken));
    if (!ok) throw new UnauthorizedException('Wrong family code');
    return true;
  }
}
