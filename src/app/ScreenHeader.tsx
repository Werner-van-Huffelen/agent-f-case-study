import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { PageHeader } from '../components';
import type { PageHeaderGuide, PageHeaderSearch } from '../components';

/** What every page header shares: the search that opens the command palette and the button for the guide. */
export interface PageChrome {
  search: PageHeaderSearch;
  guide: PageHeaderGuide;
}

const PageChromeContext = createContext<PageChrome | null>(null);

/** Provided by the shell, so a screen only says what is its own: title, one line, back link and actions. */
export const PageChromeProvider = PageChromeContext.Provider;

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
}

/**
 * The header of a screen (Q8): the shared PageHeader with the shell's search and guide filled in.
 * Outside the shell (a screen rendered on its own) it has just the title, the line and the actions.
 */
export function ScreenHeader(props: ScreenHeaderProps) {
  const chrome = useContext(PageChromeContext);
  return <PageHeader {...props} search={chrome?.search} guide={chrome?.guide} />;
}
