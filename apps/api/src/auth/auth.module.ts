import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AccessTokenService } from './access-token.service';
import { AdminGuard } from './admin.guard';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthSessionService } from './auth-session.service';
import { CsrfService } from './csrf.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { PasswordHashService } from './password-hash.service';
import { RateLimitService } from './rate-limit.service';
import { RefreshRotationService } from './refresh-rotation.service';
import { RefreshTokenService } from './refresh-token.service';

@Global()
@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    PasswordHashService,
    AccessTokenService,
    AuthSessionService,
    RefreshTokenService,
    RefreshRotationService,
    CsrfService,
    RateLimitService,
    JwtAuthGuard,
    AdminGuard,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: AdminGuard,
    },
  ],
  exports: [
    AuthService,
    PasswordHashService,
    AccessTokenService,
    AuthSessionService,
    RefreshTokenService,
    RefreshRotationService,
    CsrfService,
    RateLimitService,
    JwtAuthGuard,
    AdminGuard,
  ],
})
export class AuthModule {}
