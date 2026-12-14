# Stack

Which package or house module does each job here. Read it before you write code: lint runs after.

A row is a job with one owner that a builder could write a second time. A ban on a syntax lives
only in lint. A job a path-scoped guide owns is one line that points at it.

## Held by lint

`OWNED` and `LAYERS` in `eslint.config.js` refuse the **Not** column outside the owner.

| Job                                              | Use                                               | Not                                                    | Example                                             |
| ------------------------------------------------ | ------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------- |
| Call SahajCloud                                  | a query from `@/config/api`, under react-query    | a bare `fetch`                                         | `src/config/api/index.ts`                           |
| Report an error                                  | `reportInternalError`, `reportIntegrationWarning` | a static `@sentry/browser` import                      | `src/lib/report.ts`                                 |
| Distance, bounds, a circle                       | `@/lib/geo`, `@/lib/region-shape`                 | `@turf/*` at a call site                               | `src/lib/geo.ts`                                    |
| Render stored HTML                               | `sanitizeDescription`                             | `dangerouslySetInnerHTML` elsewhere, a second purifier | `src/components/organisms/EventDetails/sanitize.ts` |
| A dialog, drawer, menu, select, checkbox, toggle | the atom, or a new atom                           | `@radix-ui/react-*` or `vaul` at a call site           | `src/components/atoms/Modal/Modal.tsx`              |
| A floating panel                                 | `usePopover`, the `Dropdown` atom                 | `@floating-ui/react` at a call site                    | `src/hooks/use-popover.ts`                          |
| Variants and class merging                       | `tv` from `@/styles/tv`                           | `tailwind-variants`, `tailwind-merge`                  | `src/components/atoms/Chip/Chip.tsx`                |
| The focused element                              | `deepActiveElement`                               | `document.activeElement`                               | `src/lib/active-element.ts`                         |
| Copy, native share, the visitor's position       | `useCopy`, `useWebShare`, `useLocator`            | `navigator.clipboard`, `.share`, `.geolocation`        | `src/hooks/use-copy.ts`                             |
| Colour maths                                     | `@/config/theme`                                  | `colord` at a call site                                | `src/config/theme/palette.ts`                       |
| A QR code                                        | `@/lib/share/qr`                                  | `uqr` at a call site                                   | `src/lib/share/qr.ts`                               |
| A date or time on screen                         | `@/lib/time`                                      | `toLocaleDateString`, `toLocaleTimeString`, `hour12`   | `src/lib/time.ts`                                   |
| A portal                                         | `overlayContainer()`                              | `document.body`                                        | `src/lib/overlay.ts`                                |

## Held by this table only

| Job                                       | Use                                                      | Not                                                                                             | Example                                                          |
| ----------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| A string format — email, URL, date, time  | zod's own parser: `z.email()`, `z.url()`, `z.iso.date()` | `z.string().email()`, which zod 4 deprecates; `.trim().email()` has no top-level form and stays | `src/lib/shape/iso.ts`                                           |
| Date arithmetic, a machine format         | `luxon`                                                  | arithmetic on `Date`                                                                            | `src/lib/shape/calendar.ts`                                      |
| A distance on screen                      | `formatDistance`                                         | a unit chosen at the call site                                                                  | `src/lib/distance.ts`                                            |
| A breakpoint, a pointer type, less motion | `@/config/responsive`, `usePrefersReducedMotion`         | a new `window.matchMedia`                                                                       | `src/config/responsive.ts`                                       |
| An element's size                         | `useMeasured`, `useElementHeight`                        | a new `ResizeObserver`                                                                          | `src/hooks/use-measured.ts`                                      |
| A push to another view                    | `useAtlasNavigate`, the `Link` atom                      | `useNavigate` for a push; a replace or a history move keeps it                                  | `src/hooks/use-atlas-navigate.ts`                                |
| A calendar file or link                   | `@/lib/ics`                                              | a second `.ics` builder                                                                         | `src/lib/ics.ts`                                                 |
| Save a file                               | `saveBlob`                                               | an anchor built by hand                                                                         | `src/lib/download.ts`                                            |
| A form                                    | `react-hook-form` with the zod resolver                  | field state by hand; the add-a-class draft is the one store-held form                           | `src/components/organisms/RegistrationForm/RegistrationForm.tsx` |
| An interface glyph                        | `lucide-react`, imported at the call site                | an emoji, a second icon set                                                                     | `src/components/atoms/Icons/`                                    |

## Owned by a guide

| Job                                        | Guide                          |
| ------------------------------------------ | ------------------------------ |
| A lifecycle with states, or plain UI state | `docs/rules/i18n-and-state.md` |
| Server data, caching, a type from the CMS  | `docs/rules/data-layer.md`     |
| The map, a marker, place search            | `docs/rules/mapbox.md`         |
