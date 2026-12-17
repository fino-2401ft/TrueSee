import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import type { Connectivity } from '../application/connectivity';

function isReachable(state: NetInfoState): boolean {
  return Boolean(state.isConnected && state.isInternetReachable !== false);
}

export function createNetInfoConnectivity(): Connectivity {
  return {
    async isOnline() {
      return isReachable(await NetInfo.fetch());
    },
    onOnline(listener) {
      let wasOnline: boolean | null = null;
      return NetInfo.addEventListener((state) => {
        const online = isReachable(state);
        if (online && wasOnline !== true) listener();
        wasOnline = online;
      });
    },
  };
}
