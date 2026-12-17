import { DeepfakeScreen } from '../../src/presentation/DeepfakeScreen';
import { useDeps } from '../../src/presentation/deps';
import { useAuthStore } from '../../src/presentation/useAuthStore';

export default function DeepfakeRoute(): React.JSX.Element {
  const deps = useDeps();
  const user = useAuthStore(deps.authStore, (s) => s.user);

  return (
    <DeepfakeScreen
      user={user}
      pickVideo={deps.pickDeepfakeVideo}
      analyzeVideo={deps.analyzeDeepfakeVideo}
      listHistory={deps.listDeepfakeHistory}
      addHistory={deps.addDeepfakeHistory}
    />
  );
}
