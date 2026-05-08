import {
  getMultiFactorResolver,
  multiFactor,
  TotpMultiFactorGenerator,
  type MultiFactorError,
  type MultiFactorResolver,
  type TotpSecret,
  type User,
  type UserCredential,
} from 'firebase/auth';
import { auth } from './firebase';

export interface TotpEnrollmentStart {
  secret: TotpSecret;
  qrCodeUrl: string;
}

export async function startTotpEnrollment(user: User): Promise<TotpEnrollmentStart> {
  const multiFactorUser = multiFactor(user);
  const session = await multiFactorUser.getSession();
  const secret = await TotpMultiFactorGenerator.generateSecret(session);

  return {
    secret,
    qrCodeUrl: secret.generateQrCodeUrl(user.email ?? user.uid, 'GoFit'),
  };
}

export async function completeTotpEnrollment(
  user: User,
  secret: TotpSecret,
  oneTimePassword: string,
): Promise<void> {
  const assertion = TotpMultiFactorGenerator.assertionForEnrollment(secret, oneTimePassword);
  await multiFactor(user).enroll(assertion, 'Authenticator app');
}

export function getTotpSignInResolver(error: MultiFactorError): MultiFactorResolver {
  return getMultiFactorResolver(auth, error);
}

export async function resolveTotpSignIn(
  resolver: MultiFactorResolver,
  enrollmentId: string,
  oneTimePassword: string,
): Promise<UserCredential> {
  const assertion = TotpMultiFactorGenerator.assertionForSignIn(enrollmentId, oneTimePassword);
  return resolver.resolveSignIn(assertion);
}
