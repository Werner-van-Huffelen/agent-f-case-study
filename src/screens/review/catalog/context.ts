import { createContext, useContext } from 'react';
import { useA2uiSurface } from '@a2ui/react';

/** What the thread tells its cards: which surface is the one being asked now. A card that isn't it shows what it said, without buttons. */
export interface ThreadState {
  liveSurface: string | null;
  /** Whether the person may answer at all (a role that can decide, before sign-off). */
  editable: boolean;
}

export const ThreadContext = createContext<ThreadState>({ liveSurface: null, editable: false });

/** Whether the surface this component sits in is the one the agent is waiting on. */
export function useIsLive(): boolean {
  const { liveSurface, editable } = useContext(ThreadContext);
  const surface = useA2uiSurface();
  return editable && surface !== undefined && surface.id === liveSurface;
}

/** Whether the person may answer at all: the answers and questions around the chatbox only show then. */
export function useEditable(): boolean {
  return useContext(ThreadContext).editable;
}
