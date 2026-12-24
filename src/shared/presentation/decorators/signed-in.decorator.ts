import { SetMetadata } from '@nestjs/common';

export const IS_SIGNED_IN_KEY = 'isSignedIn';

/** Opens a route to anyone signed in. Ownership is checked in the handler. */
export const SignedIn = () => SetMetadata(IS_SIGNED_IN_KEY, true);
