import { TokenType } from '../../constants/enums/token-type.enum';

export interface TokenPayload {
  sub: string;
  /** The session. Only access tokens have it. */
  sid?: string;
  type: TokenType;
}
