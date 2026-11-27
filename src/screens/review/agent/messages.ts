// Small builders for A2UI v1.0 messages. The catalog id names the review's own catalog.
import type { A2uiComponent, A2uiEventAction, A2uiMessage } from './types';

export const CATALOG_ID = 'agent-f:review/v1';

export const createSurface = (surfaceId: string): A2uiMessage => ({ version: '1.0', createSurface: { surfaceId, catalogId: CATALOG_ID } });
export const updateComponents = (surfaceId: string, components: A2uiComponent[]): A2uiMessage => ({ version: '1.0', updateComponents: { surfaceId, components } });
export const updateDataModel = (surfaceId: string, value: unknown, path = '/'): A2uiMessage => ({ version: '1.0', updateDataModel: { surfaceId, path, value } });

/** An event action: `name` is what the agent hears, `context` its values (a value may be a data-model binding, `{ '@path': '/x' }`). */
export const act = (name: string, context?: Record<string, unknown>): A2uiEventAction => ({ event: { name, ...(context ? { context } : {}) } });

/** A value that is read from the surface's data model when the button is pressed. */
export const bound = (path: string): { '@path': string } => ({ '@path': path });

export const stack = (id: string, children: string[]): A2uiComponent => ({ id, component: 'Stack', children });
export const textOf = (id: string, text: string, variant: 'lead' | 'body' | 'muted' = 'body'): A2uiComponent => ({ id, component: 'Text', text, variant });

/** A new surface with its components and, where it has one, its data model: the three messages of one turn. */
export function newSurface(surfaceId: string, components: A2uiComponent[], dataModel?: Record<string, unknown>): A2uiMessage[] {
  return [createSurface(surfaceId), updateComponents(surfaceId, components), ...(dataModel ? [updateDataModel(surfaceId, dataModel)] : [])];
}
