import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { matchesSecret } from './secrets';

/** Allows the request only with `x-admin-token` equal to ADMIN_TOKEN. */
@Injectable()
export class AdminTokenGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const expected = process.env.ADMIN_TOKEN;
    if (!expected) {
      throw new ForbiddenException('Admin access is not configured');
    }
    const request = context.switchToHttp().getRequest<Request>();
    if (!matchesSecret(request.header('x-admin-token'), expected)) {
      throw new UnauthorizedException();
    }
    return true;
  }
}
