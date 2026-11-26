import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { BreadcrumbItem } from '../components';

// The top bar's breadcrumb is the company and the screen. A screen (the lineage, for one) can add
// steps after them while it is mounted: where the person has drilled to.

interface Slot {
  extra: BreadcrumbItem[];
  setExtra: (items: BreadcrumbItem[]) => void;
}

const BreadcrumbContext = createContext<Slot | null>(null);

export function BreadcrumbSlotProvider({ children }: { children: ReactNode }) {
  const [extra, setExtra] = useState<BreadcrumbItem[]>([]);
  const value = useMemo(() => ({ extra, setExtra }), [extra]);
  return <BreadcrumbContext.Provider value={value}>{children}</BreadcrumbContext.Provider>;
}

/** The steps screens have added after the screen's own title. */
export function useExtraBreadcrumbs(): BreadcrumbItem[] {
  return useContext(BreadcrumbContext)?.extra ?? [];
}

/**
 * Adds steps to the top bar's breadcrumb while the calling screen is mounted. The steps are matched by
 * key and label, so a new array each render is fine; the last step is the current one (no click).
 */
export function useBreadcrumb(items: BreadcrumbItem[]): void {
  const slot = useContext(BreadcrumbContext);
  const latest = useRef(items);
  latest.current = items;
  const signature = items.map((item) => `${item.key}\u0000${item.label}`).join('\u0001');
  const setExtra = slot?.setExtra;
  useEffect(() => {
    if (!setExtra) return;
    setExtra(latest.current.map((item) => ({ ...item, onClick: () => latest.current.find((i) => i.key === item.key)?.onClick?.() })));
    return () => setExtra([]);
  }, [signature, setExtra]);
}
