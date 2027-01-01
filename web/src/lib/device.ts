/** Which browser, on which system, for the journal: enough to understand a bug, not to follow somebody. */
export function device(agent = navigator.userAgent): { browser: string; system: string } {
  const first = (names: [string, RegExp][]) => {
    for (const [name, pattern] of names) {
      const found = pattern.exec(agent)
      if (found) return `${name} ${found[1] ?? ''}`.trim().replace('_', '.')
    }
    return 'other'
  }
  return {
    // Those that also call themselves Chrome or Safari come first.
    browser: first([
      ['Samsung Internet', /SamsungBrowser\/(\d+)/],
      ['Edge', /Edg(?:A|iOS)?\/(\d+)/],
      ['Opera', /OPR\/(\d+)/],
      ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/],
      ['Chrome', /(?:Chrome|CriOS)\/(\d+)/],
      ['Safari', /Version\/(\d+).*Safari/],
    ]),
    system: first([
      ['Android', /Android (\d+)/],
      ['iOS', /(?:iPhone|iPad).*? OS (\d+_\d+)/],
      ['Windows', /Windows/],
      ['macOS', /Mac OS X/],
      ['Linux', /Linux/],
    ]),
  }
}
