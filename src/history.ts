import { invertedEffects, isolateHistory } from "@codemirror/commands";
import { EditorState, StateEffect } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { editorInfoField } from "obsidian";
import type { LayoutStore } from "./store.ts";
import { changes, type Intent, type Delta } from "./changes.ts";

export const updateTables = StateEffect.define<Delta>();
const intents = new WeakMap<EditorState, Intent>();

export function editing(view: EditorView, intent: Intent, action: () => void) {
  const state = view.state;
  intents.set(state, intent);
  try {
    action();
  } finally {
    intents.delete(state);
  }
}

export function tableHistory(store: LayoutStore) {
  return [
    invertedEffects.of(tr => tr.effects.flatMap(effect => effect.is(updateTables)
      ? [updateTables.of({ before: effect.value.after, after: effect.value.before })] : [])),
    EditorState.transactionExtender.of(tr => {
      const intent = intents.get(tr.startState);
      if ((!intent && !tr.docChanged) || tr.effects.some(effect => effect.is(updateTables))) return null;
      const info = tr.startState.field(editorInfoField, false);
      const path = info?.file?.path;
      if (!path || (!intent && !store.entries(path))) return null;
      if (!intent && (tr.isUserEvent("undo") || tr.isUserEvent("redo"))) return null;
      const delta = changes(tr, store.entries(path) ?? {}, intent);
      if (!delta) return null;
      return { effects: updateTables.of(delta), annotations: intent ? isolateHistory.of("full") : [] };
    })
  ];
}
