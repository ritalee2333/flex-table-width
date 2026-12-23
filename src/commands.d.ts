// Provided by the host. Use its history facets, never a second history instance.
declare module "@codemirror/commands" {
  import type { Transaction, StateEffect, Facet, AnnotationType } from "@codemirror/state";
  export const invertedEffects: Facet<(transaction: Transaction) => readonly StateEffect<unknown>[]>;
  export const isolateHistory: AnnotationType<"before" | "after" | "full">;
}
