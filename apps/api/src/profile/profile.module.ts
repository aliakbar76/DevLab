import { Module } from '@nestjs/common';
import { ProfileClock } from './profile-clock';
import { ProfileStorageService } from './profile-storage';
import { ProfileController } from './profile.controller';
import { ProfileService } from './profile.service';

@Module({
  controllers: [ProfileController],
  providers: [ProfileService, ProfileStorageService, ProfileClock],
})
export class ProfileModule {}
