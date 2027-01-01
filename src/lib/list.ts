/** "Monday, Wednesday and Friday", joined the way `locale` joins a list. */
export const formatList = (items: readonly string[], locale: string): string =>
  new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(items)
