/** The only place that answers whether motion is reduced: `usePreferenceEffects` writes it to the document from the console setting and the system preference, and every style and script reads it back. */
export function motionIsReduced(): boolean {
  return document.documentElement.dataset.motion === 'reduced'
}

export function revealScrollBehavior(): ScrollBehavior {
  return motionIsReduced() ? 'instant' : 'smooth'
}
