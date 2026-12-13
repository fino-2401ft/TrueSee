/** Port for network reachability, so use cases do not import NetInfo. */
export interface Connectivity {
  isOnline(): Promise<boolean>;
  /** Calls `listener` each time the device regains a connection. */
  onOnline(listener: () => void): () => void;
}
