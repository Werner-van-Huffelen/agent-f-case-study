// Ask for your own view (F18, decision 118): the chat overlay on every screen, "My views" in the sidebar, and the
// command palette's "Show this view". The parser itself is in `src/domain/views/`.
export { ChatOverlay, isChatShortcut } from './ChatOverlay';
export { ViewReplyView } from './ViewReplyView';
export { clearChatInbox, sendToChat, useChatInbox } from './inbox';
export { useMyViews } from './MyViews';
export { usePaletteView } from './usePaletteView';
export { useViewChat, useViewContext } from './useViewChat';
export type { ViewChat } from './useViewChat';
export { buildReply, chipsOf, isView, nothingReply, readingOf, withPartner } from './reply';
export type { ViewReply, ViewQuestion, ViewTotal } from './reply';
export { planScreen } from './plan';
export { VIEW_OF_TARGET, targetOfView } from './targets';
