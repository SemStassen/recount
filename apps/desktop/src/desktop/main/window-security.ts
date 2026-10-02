const permittedExternalSchemes = new Set(["http:", "https:", "mailto:"]);

/**
 * Returns a normalized URL that may safely be opened by the operating system.
 *
 * Electron passes external URLs to the platform opener. Restrict this to web and
 * mail URLs so untrusted renderer content cannot ask it to open local files or
 * executables.
 */
export const safeExternalUrl = (target: string): string | undefined => {
  const url = URL.parse(target);

  return url !== null && permittedExternalSchemes.has(url.protocol)
    ? url.href
    : undefined;
};
