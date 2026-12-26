import { createParamDecorator, ExecutionContext } from '@nestjs/common';

// @CurrentUser() → raccourci pour récupérer req.user (rempli par JwtStrategy)
export const CurrentUser = createParamDecorator(
  (data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);