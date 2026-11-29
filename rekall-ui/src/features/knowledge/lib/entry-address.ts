const WEB_ADDRESS = /^https?:\/\/\S+$/i

/** Whether the address opens in a browser; a command or a path is copied instead. */
export function isWebAddress(address: string): boolean {
  return WEB_ADDRESS.test(address)
}

/** The address cut where a line may break, so a long URL wraps at its separators. */
export function addressSegments(address: string): string[] {
  return address.split(/(?<=[/?=&.])(?=[^/])/)
}
