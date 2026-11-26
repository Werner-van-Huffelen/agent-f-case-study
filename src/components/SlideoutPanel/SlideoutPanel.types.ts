import type { ReactNode } from 'react';
import type { TabsProps } from '../Tabs/Tabs.types';

export interface SlideoutPanelProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Accessible name of the close button. */
  closeLabel: string;
  /** Optional tabs under the header. The caller renders the matching content as children. */
  tabs?: TabsProps;
  /** Optional footer, for example a primary action. */
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
}
