const permittedExternalSchemes = new Set(["http:", "https:", "mailto:"]);

/**
 * Returns a normalized URL that the operating system can safely open.
 *
 * Electron sends external URLs to the platform opener. Only web and mail URLs
 * pass, so untrusted renderer content cannot open local files or executables.
 */
export const safeExternalUrl = (target: string): string | undefined => {
  const url = URL.parse(target);

  if (url === null || !permittedExternalSchemes.has(url.protocol)) {
    return undefined;
  }

  return url.href;
};
