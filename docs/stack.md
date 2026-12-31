# Stack

Which package or house module does each job here. Read it before you write code: lint runs after.

A row is a job with one owner that a builder could write a second time. A ban on a syntax lives
only in lint. A job a path-scoped guide owns is one line that points at it.

## Held by lint

`OWNED` and `LAYERS` in `eslint.config.js` refuse the **Not** column outside the owner.

| Job                                              | Use                                               | Not                                                                                                    | Example                                             |
| ------------------------------------------------ | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| Call SahajCloud                                  | a query from `@/config/api`, under react-query    | a bare `fetch`                                                                                         | `src/config/api/index.ts`                           |
| Report an error                                  | `reportInternalError`, `reportIntegrationWarning` | a static `@sentry/browser` import                                                                      | `src/lib/report.ts`                                 |
| Distance, bounds, a circle                       | `@/lib/geo`, `@/lib/region-shape`                 | `@turf/*` at a call site                                                                               | `src/lib/geo.ts`                                    |
| Render stored HTML                               | `sanitizeDescription`                             | `dangerouslySetInnerHTML` elsewhere, a second purifier                                                 | `src/components/organisms/EventDetails/sanitize.ts` |
| A dialog, drawer, menu, select, checkbox, toggle | the atom, or a new atom                           | `@radix-ui/react-*` or `vaul` at a call site                                                           | `src/components/atoms/Modal/Modal.tsx`              |
| A floating panel                                 | `usePopover`, the `Popover` atom, `popoverPanel`  | `@floating-ui/react` at a call site                                                                    | `src/hooks/use-popover.ts`                          |
| Variants and class merging                       | `tv` from `@/styles/tv`                           | `tailwind-variants`, `tailwind-merge`                                                                  | `src/components/atoms/Chip/Chip.tsx`                |
| The focused element                              | `deepActiveElement`                               | `document.activeElement`                                                                               | `src/lib/active-element.ts`                         |
| The reading direction                            | `useDirection`                                    | `i18n.dir()`                                                                                           | `src/components/atoms/direction.ts`                 |
| Copy, native share, the visitor's position       | `useCopy`, `useWebShare`, `useLocator`            | `navigator.clipboard`, `.share`, `.geolocation`                                                        | `src/hooks/use-copy.ts`                             |
| Colour maths                                     | `@/config/theme`                                  | `colord` at a call site                                                                                | `src/config/theme/palette.ts`                       |
| A QR code                                        | `@/lib/share/qr`                                  | `uqr` at a call site                                                                                   | `src/lib/share/qr.ts`                               |
| A date or time on screen                         | `@/lib/time`                                      | `toLocaleDateString`, `toLocaleTimeString`, `hour12`, `Intl.DateTimeFormat`, `Intl.RelativeTimeFormat` | `src/lib/time.ts`                                   |
| A distance on screen                             | `formatDistance`, which chooses the unit          | `Intl.NumberFormat` at a call site                                                                     | `src/lib/distance.ts`                               |
| A breakpoint, a pointer type, a colour scheme    | `@/config/responsive`, `usePrefersReducedMotion`  | a `matchMedia` of your own, on any window                                                              | `src/config/responsive.ts`                          |
| Styles on the page                               | the build's sheet, adopted by each entry          | `document.head` at a call site                                                                         | `src/styles/sheet.ts`                               |
| An atom's route or stored state                  | a prop, or the `Link` atom                        | `react-router` or `@/config/store` inside `atoms/`                                                     | `src/components/atoms/Link/Link.tsx`                |
| A portal                                         | `overlayContainer()`                              | `document.body`                                                                                        | `src/lib/overlay.ts`                                |

## Held by this table only

A row stays here where a ban would have to exempt every file that already holds one, which
restates the row in config rather than refusing anything new. `useMeasured` answers one element's
size as a rendered value; each hand-rolled `ResizeObserver` needs the previous value, several
observed elements, or a side effect instead of a render, so each would be an owner.

| Job                               | Use                                       | Not                                                                   | Example                                                          |
| --------------------------------- | ----------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Date arithmetic, a machine format | `luxon`                                   | arithmetic on `Date`                                                  | `src/lib/shape/calendar.ts`                                      |
| An element's size, rendered       | `useMeasured`, `useElementHeight`         | a new `ResizeObserver` for one element's size                         | `src/hooks/use-measured.ts`                                      |
| A push to another view            | `useAtlasNavigate`, the `Link` atom       | `useNavigate` for a push; a replace or a history move keeps it        | `src/hooks/use-atlas-navigate.ts`                                |
| A calendar file or link           | `@/lib/ics`                               | a second `.ics` builder                                               | `src/lib/ics.ts`                                                 |
| Save a file                       | `saveBlob`                                | an anchor built by hand                                               | `src/lib/download.ts`                                            |
| A form                            | `react-hook-form` with the zod resolver   | field state by hand; the add-a-class draft is the one store-held form | `src/components/organisms/RegistrationForm/RegistrationForm.tsx` |
| An interface glyph                | `lucide-react`, imported at the call site | an emoji, a second icon set                                           | `src/components/atoms/Icons/`                                    |

## Owned by a guide

| Job                                        | Guide                          |
| ------------------------------------------ | ------------------------------ |
| A lifecycle with states, or plain UI state | `docs/rules/i18n-and-state.md` |
| Server data, caching, a type from the CMS  | `docs/rules/data-layer.md`     |
| The map, a marker, place search            | `docs/rules/mapbox.md`         |
