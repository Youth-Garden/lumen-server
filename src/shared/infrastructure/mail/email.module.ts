import { Module } from '@nestjs/common';
import { TypedConfigService } from '../config';
import { EmailService } from './email.service';

@Module({
  providers: [EmailService, TypedConfigService],
  exports: [EmailService],
})
export class EmailModule {}
