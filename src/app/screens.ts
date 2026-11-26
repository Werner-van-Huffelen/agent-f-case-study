import type { ComponentType } from 'react';
import { ArrivalScreen } from '../screens/arrival';
import { BooksScreen } from '../screens/books';
import { DecisionsScreen } from '../screens/decisions';
import { HandoverScreen } from '../screens/handover';
import { HomeScreen } from '../screens/home';
import { WelcomeScreen } from '../screens/welcome';
import type { View } from './views';

// Which component shows each view. Every screen lives in its own folder under src/screens/ and is
// exported from its index.ts, so a screen is replaced by changing that folder, not this file.
// The right-hand panels (`GuidePanel`, `LineagePanel`) are used by the shell the same way.
export const SCREENS: Record<View, ComponentType> = {
  welcome: WelcomeScreen,
  arrival: ArrivalScreen,
  home: HomeScreen,
  decisions: DecisionsScreen,
  books: BooksScreen,
  handover: HandoverScreen,
};
