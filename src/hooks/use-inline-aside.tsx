import {
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  createContext,
  useContext,
  useMemo,
  useState,
} from 'react'
import { createPortal } from 'react-dom'

/**
 * One box the inline embed owns and a view fills from wherever it renders, so no view branches on
 * the embed's form: a provider, a hook for whether it is on screen, and an otherwise-empty portal.
 *
 * The pieces are named rather than inline because `react-hooks` reads a hook call by the name of
 * the function holding it, and an anonymous one fails lint.
 */
function inlineSlot(name: string) {
  const Context = createContext<HTMLElement | null>(null)

  function useTarget() {
    return useContext(Context)
  }

  function Portal({ children }: { children: ReactNode }) {
    const target = useTarget()

    return target && createPortal(children, target)
  }

  Portal.displayName = name

  return { Provider: Context.Provider, use: useTarget, Portal }
}

/**
 * The box under the inline embed's map, for what a view shows beside the map rather than in its
 * column: a class's Register and actions. `null` in a drawer and in a map-less embed, where the
 * view keeps them in its own flow.
 *
 * Its own module, free of the map, because EventView and the class panel read it.
 */
export const {
  Provider: InlineAsideProvider,
  use: useInlineAside,
  Portal: InlineAside,
} = inlineSlot('InlineAside')

/**
 * The box above the inline embed's page heading, for what a view leads with ahead of that
 * heading: a class's way back, since the heading names the class. `null` anywhere else.
 */
export const {
  Provider: InlineAboveProvider,
  use: useInlineAbove,
  Portal: InlineAbove,
} = inlineSlot('InlineAbove')

/**
 * The start of the toolbar above the inline embed's map, for a view's own control that belongs
 * beside the filter buttons: a list's Calendar, or the calendar's List. `null` wherever that row
 * is not on screen (a drawer, a map-less embed), where the view keeps the control in its own row.
 */
export const {
  Provider: InlineToolsProvider,
  use: useInlineTools,
  Portal: InlineTools,
} = inlineSlot('InlineTools')

const InlineLeadContext = createContext<HTMLElement | null | undefined>(undefined)

export const InlineLeadProvider = InlineLeadContext.Provider

/** What is typed into a view's place search, with the `?q` it was typed over. */
export interface SearchDraft {
  text: string
  over: string
}

const LeadDraftContext = createContext<
  readonly [SearchDraft | undefined, Dispatch<SetStateAction<SearchDraft | undefined>>] | undefined
>(undefined)

/** `InlineLead`'s hold on the place search's draft. `undefined` where the field is under none. */
export const useLeadDraft = () => useContext(LeadDraftContext)

/**
 * The bands a view leads its list with where its route holds a place search (`hasSearchChrome`).
 * In one column the inline embed draws them ahead of its map, so that is where they render
 * (`InlineColumns`), and a keyboard reaches the search before the map, as the eye does. Beside the
 * map and in a drawer (`undefined`) they stay in the view's flow. `null` while the embed has yet
 * to measure itself: nothing renders, so the bands mount once. ⚠ Changing host remounts them, so
 * what the visitor has typed into the search is held here, above that (`useLeadDraft`).
 */
export function InlineLead({ children }: { children: ReactNode }) {
  const host = useContext(InlineLeadContext)
  const [draft, setDraft] = useState<SearchDraft>()
  const held = useMemo(() => [draft, setDraft] as const, [draft])
  const bands = <LeadDraftContext.Provider value={held}>{children}</LeadDraftContext.Provider>

  return host === undefined ? bands : host && createPortal(bands, host)
}
