import { ChevronDown, Globe } from 'lucide-react'
import clsx from 'clsx'

import { Button, type ToolbarVariant, toolbarButton } from '@/components/atoms/Button'
import { Menu } from '@/components/atoms/Menu'
import embed from '@/config/embed'
import { listedLocales, localeList, matchLocale } from '@/config/i18n-options'
import { useLocalePick } from '@/config/store'
import { useAvailableLocales } from '@/hooks/use-available-locales'
import { useLocale } from '@/hooks/use-locale'

/**
 * A language named in itself ("Français", "Deutsch"), as a visitor who reads it looks for it.
 * Capitalised in that language's own rules, since some name themselves in lower case.
 */
function nativeLanguageName(code: string): string {
  const own = new Intl.DisplayNames([code], { type: 'language' }).of(code) ?? code

  return own.charAt(0).toLocaleUpperCase(code) + own.slice(1)
}

export type LanguageMenuProps = {
  /** Where it sits: ending a toolbar's row, among the map's floating buttons, or in a drawer header, where it draws the globe alone. */
  variant?: ToolbarVariant | 'header'
  className?: string
}

/** The host's listed languages SahajCloud publishes, in the host's order. */
// Read here, not in the eager hooks: `@/config/embed` there regroups the boot chunks (`pnpm size`).
// An unproven set offers nothing, and the floor under a proven one is English alone, so neither
// can reach the two languages the menu needs.
const useListed = () => listedLocales(localeList(embed.config.locale), useAvailableLocales() ?? [])

/** Whether `LanguageMenu` draws anything, for a layout that has to leave it room. */
export const useLanguageMenuShown = (): boolean => useListed().length >= 2

/**
 * The atlas's own language, offered only where the host lists two or more published languages on
 * its `locale` (`listedLocales`): it draws nothing otherwise. A pick lasts the page load: it is
 * stored for `AppShell`'s language effect to apply (`useLocalePick`), and nothing reaches the
 * host's address. For the language a class is taught in, use `LanguagePicker`.
 */
export function LanguageMenu({ variant = 'inline', className }: LanguageMenuProps) {
  const { t, locale } = useLocale()
  const listed = useListed()

  if (listed.length < 2) return null

  const current = matchLocale(locale, listed) ?? listed[0]
  const name = nativeLanguageName(current)
  const label = t('common.chrome.display_language')
  // shortcut: the base tag alone, so two listed regions of one language would read alike; name the
  // region too once a host lists two (SahajCloud publishes one Portuguese today).
  const code = current.split('-')[0].toUpperCase()

  return (
    <Menu>
      <Menu.Trigger asChild>
        {variant === 'header' ? (
          <Button {...toolbarButton('header')} iconOnly className={className} icon={Globe}>
            {`${label}: ${name}`}
          </Button>
        ) : (
          <Button
            {...toolbarButton(variant)}
            className={clsx('shrink-0 icon:text-[16px]', className)}
            icon={Globe}
          >
            {/* The code alone, which keeps the button one width for every language; a screen
                reader hears the name too, and still the code it can see (WCAG 2.5.3). */}
            <span className="sr-only">
              {label}: <span lang={current}>{name}</span>{' '}
            </span>
            {code}
            <ChevronDown aria-hidden className="shrink-0 opacity-70" size={16} />
          </Button>
        )}
      </Menu.Trigger>
      <Menu.Content align="end">
        <Menu.RadioGroup value={current} onChange={(picked) => useLocalePick.setState({ picked })}>
          {listed.map((option) => (
            <Menu.RadioItem key={option} lang={option} value={option}>
              {nativeLanguageName(option)}
            </Menu.RadioItem>
          ))}
        </Menu.RadioGroup>
      </Menu.Content>
    </Menu>
  )
}
