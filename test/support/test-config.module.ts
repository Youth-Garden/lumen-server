import { ConfigModule } from '@nestjs/config';
import {
  appConfig,
  infrastructureConfig,
} from '../../src/shared/infrastructure/config';

export const testConfigModule = () =>
  ConfigModule.forRoot({
    isGlobal: true,
    ignoreEnvFile: true,
    load: [appConfig, infrastructureConfig],
  });
