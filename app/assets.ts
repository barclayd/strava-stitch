// Static reading pages need no client runtime. Interactive pages preload only their own entries.
export type ClientFeatures = 'workspace' | 'preview' | 'example' | 'files'
export const entryHref = '/client/entry.js'
export const entryPreloads: Record<ClientFeatures, string[]> = {
  files: ['/client/gpx-files.js'],
  workspace: ['/client/workspace.js', '/client/route-map.js'],
  preview: ['/client/route-map.js', '/client/upload-form.js'],
  example: ['/client/example-flow.js', '/client/route-map.js'],
}
