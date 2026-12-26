import { Inject, Logger, Optional } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import axios from 'axios';
import { randomUUID } from 'crypto';
import {
  APP_SETTING_REPOSITORY,
  type IAppSettingRepository,
} from '../../../setting/application/ports/app-setting.repository';
import { GoogleAuthService } from '../../../../shared/application/services';
import { FILE_STORAGE } from '../../../../shared/application/ports/file-storage';
import type { IFileStorage } from '../../../../shared/application/ports/file-storage';
import { AppException } from '../../../../shared/domain/exceptions';
import { describeError } from '../../../../shared/infrastructure/logging/describe-error';
import { AuthProvider } from '../../domain/enums/auth-provider.enum';
import { AuthEx } from '../../domain/exceptions/auth.exception';
import type { IUserRepository } from '../../domain/repositories/user.repository.interface';
import { USER_REPOSITORY } from '../../domain/repositories/user.repository.interface';
import { GoogleLoginCommand } from './google-login.command';

import { User } from '../../domain/entities/user.entity';
import { SignInService } from '../services/sign-in.service';
import { GoogleLoginResponseDto } from '../responses/auth-tokens.response.dto';

@CommandHandler(GoogleLoginCommand)
export class GoogleLoginHandler implements ICommandHandler<
  GoogleLoginCommand,
  GoogleLoginResponseDto
> {
  private readonly logger = new Logger(GoogleLoginHandler.name);

  constructor(
    @Inject(USER_REPOSITORY) private readonly userRepository: IUserRepository,
    private readonly signInService: SignInService,
    private readonly googleAuthService: GoogleAuthService,
    @Inject(FILE_STORAGE) private readonly fileStorage: IFileStorage,
    @Optional()
    @Inject(APP_SETTING_REPOSITORY)
    private readonly appSettings?: IAppSettingRepository,
  ) {}

  private async downloadAndUploadAvatar(
    googlePictureUrl: string,
  ): Promise<{ url: string; key: string | null }> {
    try {
      const response = await axios.get<Buffer>(googlePictureUrl, {
        responseType: 'arraybuffer',
        timeout: 10000,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        },
      });
      const buffer = Buffer.from(response.data);
      const contentType =
        (response.headers['content-type'] as string) || 'image/jpeg';
      const ext = contentType.includes('png') ? 'png' : 'jpg';
      const key = `avatars/${randomUUID()}.${ext}`;

      const url = await this.fileStorage.uploadFile(buffer, key, contentType);
      return { url, key };
    } catch (err: unknown) {
      this.logger.error(
        'Copying the Google picture failed',
        describeError(err),
      );
      return { url: googlePictureUrl, key: null };
    }
  }

  async execute(command: GoogleLoginCommand): Promise<GoogleLoginResponseDto> {
    const payload = await this.googleAuthService.verifyIdToken(command.idToken);

    if (!payload.email) {
      throw new AppException(AuthEx.InvalidCredentials);
    }
    const email = payload.email.toLowerCase();
    const googleName = payload.name || null;
    const rawGooglePicture = payload.picture || null;

    // Accounts created before emails were lower-cased may keep capital letters.
    let user =
      (await this.userRepository.findByEmail(email)) ??
      (await this.userRepository.findByEmail(payload.email));

    if (!user) {
      if (this.appSettings && !(await this.appSettings.isRegistrationOpen())) {
        throw new AppException(AuthEx.RegistrationClosed);
      }
      // Download Google profile picture & upload to our system storage (R2/S3)
      const avatar = rawGooglePicture
        ? await this.downloadAndUploadAvatar(rawGooglePicture)
        : null;

      // Auto register with system-stored avatar and full name (first time registration only)
      const newUser = User.create(
        email,
        AuthProvider.GOOGLE,
        payload.sub,
        null,
        googleName,
        avatar?.url,
        avatar?.key,
      );
      user = await this.userRepository.save(newUser);
    }
    return this.signInService.signIn(
      user,
      command.userAgent,
      command.ipAddress,
    );
  }
}
