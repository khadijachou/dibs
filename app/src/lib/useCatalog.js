// 2.1.3: the catalogue loads after Home is fresh (App.jsx start), so anything that reads findItem / getCatalog /
// catalogBrands during render must subscribe here to re-render when it lands. useCatalogReady() returns a stable
// { loaded, fromServer } that changes once, when loadCatalog / refreshCatalog resolve (success or failure).
import { useSyncExternalStore } from 'react'
import { subscribeCatalog, catalogState } from './catalog.js'

export function useCatalogReady() {
  return useSyncExternalStore(subscribeCatalog, catalogState, catalogState)
}
