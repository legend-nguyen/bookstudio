// Runtime globals @bs/shared needs but that live in neither ES lib; shared must not pull DOM/node types.
// setTimeout exists in every runtime shared targets (browser, Node).
declare function setTimeout(fn: () => void, ms?: number): number;
declare function clearTimeout(id: number | undefined): void;
/** Opaque here (DocStore / NormalizedImage only); merges with the real DOM Blob in apps. */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
interface Blob {}
/** Opaque here (DocStore.putAsset options only); merges with the real DOM AbortSignal in apps. */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
interface AbortSignal {}
