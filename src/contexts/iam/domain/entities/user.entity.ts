import { AuthProvider } from '../enums/auth-provider.enum';
import { AppException } from '../../../../shared/domain/exceptions';
import { DEFAULT_TIME_ZONE } from '../../../../shared/constants/time-zone.constants';
import { Locale } from '../../../../shared/domain/types/translation.type';
import { TimeZoneMode } from '../enums/time-zone-mode.enum';
import { AuthEx } from '../exceptions/auth.exception';
import { AggregateRoot } from '@nestjs/cqrs';
import { randomUUID } from 'crypto';

export class User extends AggregateRoot {
  private constructor(
    private readonly _id: string,
    private readonly _email: string,
    private readonly _authProvider: AuthProvider,
    private readonly _providerId: string | null,
    private readonly _planId: string | null,
    private readonly _createdAt: Date,
    private readonly _updatedAt: Date,
    private _fullName: string | null = null,
    private _avatarUrl: string | null = null,
    private _phone: string | null = null,
    private readonly _isLocked = false,
    private readonly _isDeleted = false,
    private readonly _timeZone = DEFAULT_TIME_ZONE,
    private readonly _timeZoneMode = TimeZoneMode.AUTO,
    private _avatarStorageKey: string | null = null,
    private readonly _language: Locale = Locale.VI,
  ) {
    super();
  }

  static create(
    email: string,
    authProvider: AuthProvider = AuthProvider.EMAIL,
    providerId: string | null = null,
    planId: string | null = null,
    fullName: string | null = null,
    avatarUrl: string | null = null,
    avatarStorageKey: string | null = null,
  ): User {
    const user = new User(
      randomUUID(),
      email,
      authProvider,
      providerId,
      planId,
      new Date(),
      new Date(),
      fullName,
      avatarUrl,
      null,
      false,
      false,
      DEFAULT_TIME_ZONE,
      TimeZoneMode.AUTO,
      avatarStorageKey,
    );
    return user;
  }

  static restore(
    id: string,
    email: string,
    authProvider: AuthProvider,
    providerId: string | null,
    planId: string | null,
    createdAt: Date,
    updatedAt: Date,
    fullName: string | null,
    avatarUrl: string | null,
    phone: string | null,
    isLocked: boolean,
    isDeleted: boolean,
    timeZone: string,
    timeZoneMode: TimeZoneMode,
    avatarStorageKey: string | null,
    language: Locale = Locale.VI,
  ): User {
    return new User(
      id,
      email,
      authProvider,
      providerId,
      planId,
      createdAt,
      updatedAt,
      fullName,
      avatarUrl,
      phone,
      isLocked,
      isDeleted,
      timeZone,
      timeZoneMode,
      avatarStorageKey,
      language,
    );
  }

  get id(): string {
    return this._id;
  }
  get email(): string {
    return this._email;
  }
  get authProvider(): AuthProvider {
    return this._authProvider;
  }
  get providerId(): string | null {
    return this._providerId;
  }
  get planId(): string | null {
    return this._planId;
  }
  get createdAt(): Date {
    return this._createdAt;
  }
  get updatedAt(): Date {
    return this._updatedAt;
  }
  get fullName(): string | null {
    return this._fullName;
  }
  get language(): Locale {
    return this._language;
  }
  get avatarUrl(): string | null {
    return this._avatarUrl;
  }
  /** The stored file that belongs to this account. Never send it to a client. */
  get avatarStorageKey(): string | null {
    return this._avatarStorageKey;
  }
  get phone(): string | null {
    return this._phone;
  }
  get isLocked(): boolean {
    return this._isLocked;
  }
  get isDeleted(): boolean {
    return this._isDeleted;
  }
  get timeZone(): string {
    return this._timeZone;
  }
  get timeZoneMode(): TimeZoneMode {
    return this._timeZoneMode;
  }

  assertCanSignIn(): void {
    if (this._isDeleted) throw new AppException(AuthEx.InvalidCredentials);
    if (this._isLocked) throw new AppException(AuthEx.AccountLocked);
  }

  /**
   * Returns the key of a stored picture that no longer belongs to the account.
   * Delete that file only after the change is saved.
   */
  updateProfile(
    fullName?: string,
    avatarUrl?: string | null,
    phone?: string | null,
  ): string | null {
    if (fullName !== undefined) this._fullName = fullName;
    if (phone !== undefined) this._phone = phone;
    if (avatarUrl === undefined || avatarUrl === this._avatarUrl) return null;

    const droppedKey = this._avatarStorageKey;
    this._avatarUrl = avatarUrl;
    this._avatarStorageKey = null;
    return droppedKey;
  }
}
