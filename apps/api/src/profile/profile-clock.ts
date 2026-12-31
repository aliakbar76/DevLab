import { Injectable } from '@nestjs/common';
import { currentProfileDate } from '@devlab/contracts';

@Injectable()
export class ProfileClock {
  now(): Date {
    return new Date();
  }

  today(): string {
    return currentProfileDate(this.now());
  }
}
