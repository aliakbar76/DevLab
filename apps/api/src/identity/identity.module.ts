import { Global, Module } from '@nestjs/common';

/**
 * Identity types and the CurrentAuthUser decorator live here.
 * Authentication is provided by AuthModule (JWT).
 */
@Global()
@Module({})
export class IdentityModule {}
