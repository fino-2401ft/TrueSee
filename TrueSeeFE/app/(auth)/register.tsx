import { useDeps } from '../../src/presentation/deps';
import { RegisterScreen } from '../../src/presentation/RegisterScreen';

export default function RegisterRoute(): React.JSX.Element {
  const { register, updateProfile } = useDeps();
  return <RegisterScreen register={register} updateProfile={updateProfile} />;
}
