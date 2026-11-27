// What a screen needs from the app foundation. Import from here, not from the individual files.
export { useApp, usePermissions, useNow, useRole, useToday } from './AppState';
export type { AppActions } from './AppState';
export { useAppData, useOpenCounts } from './AppData';
export type { AppData, OpenCounts } from './AppData';
export { useNavigator } from './Navigation';
export type { LineageTarget, Navigator, Panel } from './Navigation';
export { ScreenHeader } from './ScreenHeader';
export { useProfile, useProfileNotice, useT } from '../profile';
export { ViewPlaceholder } from './ViewPlaceholder';
export { VIEWS, STEP_VIEWS, canOpenView, nextStep, resumeView, stepOfView, stepsFor, viewOfStep } from './views';
export type { View } from './views';
export type { AppState, DecisionRecord, InviteRecord, SavedView, SignOffRecord, WaitingRecord, StorageLike } from './state';
