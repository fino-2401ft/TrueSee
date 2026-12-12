import { useDeps } from '../../src/presentation/deps';
import { LoginScreen } from '../../src/presentation/LoginScreen';

export default function LoginRoute(): React.JSX.Element {
  const { signIn, checkBackendStatus } = useDeps();
  return (
    <LoginScreen signIn={signIn} checkBackendStatus={checkBackendStatus} />
  );
}
