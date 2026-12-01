import { createContext, useContext } from 'react';
import type { Snapshot, Profile } from './types';
export const WorkspaceContext = createContext<{
  db: Snapshot;
  profile: Profile;
  refresh: () => Promise<void>;
  notify: (message: string) => void;
}>(null!);
export const useWorkspace = () => useContext(WorkspaceContext);
