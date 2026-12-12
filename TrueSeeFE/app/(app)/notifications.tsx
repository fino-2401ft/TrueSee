import { NotificationsScreen } from '../../src/presentation/NotificationsScreen';
import { useDeps } from '../../src/presentation/deps';
import { useAuthStore } from '../../src/presentation/useAuthStore';

export default function NotificationsRoute(): React.JSX.Element {
  const deps = useDeps();
  const user = useAuthStore(deps.authStore, (s) => s.user);

  return (
    <NotificationsScreen
      user={user}
      listNotifications={deps.listNotifications}
      markRead={deps.markNotificationRead}
      markAllRead={deps.markAllNotificationsRead}
      followUser={deps.followUser}
    />
  );
}
