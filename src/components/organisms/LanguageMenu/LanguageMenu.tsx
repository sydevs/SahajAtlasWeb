import { ChevronDown, Globe } from 'lucide-react'

import {
  Button,
  type ButtonProps,
  type ToolbarVariant,
  toolbarButton,
} from '@/components/atoms/Button'
import { Menu } from '@/components/atoms/Menu'
import embed from '@/config/embed'
import { listedLocales, localeList, matchLocale } from '@/config/i18n-options'
import { useLocalePick } from '@/config/store'
import { useAvailableLocales } from '@/hooks/use-available-locales'
import { useLocale } from '@/hooks/use-locale'

const nativeNames = new Map<string, string>()

/**
 * A language named in itself ("Français", "Deutsch"), as a visitor who reads it looks for it.
 * Capitalised in that language's own rules, since some name themselves in lower case.
 */
function nativeLanguageName(code: string): string {
  let name = nativeNames.get(code)

  if (name !== undefined) return name

  try {
    const own = new Intl.DisplayNames([code], { type: 'language' }).of(code) ?? code

    name = own.charAt(0).toLocaleUpperCase(code) + own.slice(1)
  } catch {
    name = code
  }
  nativeNames.set(code, name)

  return name
}

export type LanguageMenuProps = {
  /** The row it ends: a toolbar's, or the map's floating buttons. */
  variant?: ToolbarVariant
  /** Draws it as a drawer header's globe icon instead, in that header's own control look. */
  header?: Pick<ButtonProps, 'className' | 'size' | 'variant' | 'isIconOnly'>
}

/** The host's listed languages SahajCloud publishes, in the host's order. */
// Read here, not in the eager hooks: `@/config/embed` there regroups the boot chunks (`pnpm size`).
const useListed = () => listedLocales(localeList(embed.config.locale), useAvailableLocales())

/** A picker needs a choice to offer. */
const offersChoice = (listed: readonly string[]) => listed.length >= 2

/** Whether `LanguageMenu` draws anything, for a layout that has to leave it room. */
export const useLanguageMenuShown = (): boolean => offersChoice(useListed())

/**
 * The atlas's own language, offered only where the host lists two or more published languages on
 * its `locale` (`listedLocales`). A pick lasts the page load: it is stored for `AppShell`'s
 * language effect to apply (`useLocalePick`), and nothing reaches the host's address.
 */
export function LanguageMenu({ variant = 'inline', header }: LanguageMenuProps) {
  const { t, locale } = useLocale()
  const listed = useListed()

  if (!offersChoice(listed)) return null

  const current = matchLocale(locale, listed) ?? listed[0]
  const name = nativeLanguageName(current)
  // shortcut: the base tag alone, so two listed regions of one language would read alike; name the
  // region too once a host lists two (SahajCloud publishes one Portuguese today).
  const code = current.split('-')[0].toUpperCase()

  return (
    <Menu>
      <Menu.Trigger asChild>
        {header ? (
          <Button {...header} aria-label={`${t('common.a11y.display_language')}: ${name}`}>
            <Globe aria-hidden size={20} />
          </Button>
        ) : (
          <Button {...toolbarButton(variant)} className="shrink-0">
            <Globe aria-hidden size={16} />
            {/* The code alone, which keeps the button one width for every language; a screen
                reader hears the name too, and still the code it can see (WCAG 2.5.3). */}
            <span className="sr-only">
              {t('common.a11y.display_language')}: <span lang={current}>{name}</span>{' '}
            </span>
            {code}
            <ChevronDown aria-hidden className="shrink-0 opacity-70" size={16} />
          </Button>
        )}
      </Menu.Trigger>
      <Menu.Content align="end">
        <Menu.RadioGroup
          value={current}
          onValueChange={(picked) => useLocalePick.setState({ picked })}
        >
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
