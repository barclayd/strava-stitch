/** The app's Content Security Policy. Pages may add form targets or forbid framing entirely. */
export function contentSecurityPolicy(
  options: { formAction?: string[]; frameAncestors?: string; frameSrc?: string } = {},
) {
  const formAction = ["'self'", 'https://www.strava.com', ...(options.formAction ?? [])]
  return (
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self'; font-src 'self'; connect-src 'self'; " +
    `frame-ancestors ${options.frameAncestors ?? 'https://danbarclay.dev'}; base-uri 'none'; form-action ${[...new Set(formAction)].join(' ')}` +
    (options.frameSrc ? `; frame-src ${options.frameSrc}` : '')
  )
}
