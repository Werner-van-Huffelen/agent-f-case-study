import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { PageHeader } from '../components';
import type { PageHeaderSearch } from '../components';

/** What every page header shares: the search that opens the command palette. The guide is the floating chat, not a header button (decision 129). */
export interface PageChrome {
  search: PageHeaderSearch;
}

const PageChromeContext = createContext<PageChrome | null>(null);

/** Provided by the shell, so a screen only says what is its own: title, one line, back link and actions. */
export const PageChromeProvider = PageChromeContext.Provider;

/** The shell's shared parts, for a list that shows Search and filter in its own toolbar (decision 245). */
export const usePageChrome = (): PageChrome | null => useContext(PageChromeContext);

export interface ScreenHeaderProps {
  title: string;
  /** Id of the h1, for a section named by it. */
  titleId?: string;
  /** One muted line under the title. */
  subtitle?: string;
  /** Where the level above is, for a page with a level below it. */
  back?: { label: string; onClick: () => void };
  /** Badges beside the title. */
  meta?: ReactNode;
  /** The page's own action: a secondary, a primary or the one coral cta. */
  actions?: ReactNode;
  /** Tabs that switch the page's views, in the header. */
  tabs?: ReactNode;
  /** Small tools before the search, such as a help icon. */
  toolsStart?: ReactNode;
  /** No search in this header: the arrival overview has nothing to search yet (decision 144). */
  noSearch?: boolean;
}

/**
 * The header of a screen (Q8): the shared PageHeader with the shell's search and guide filled in.
 * Outside the shell (a screen rendered on its own) it has just the title, the line and the actions.
 */
export function ScreenHeader({ noSearch = false, ...props }: ScreenHeaderProps) {
  const chrome = useContext(PageChromeContext);
  return <PageHeader {...props} search={noSearch ? undefined : chrome?.search} />;
}
