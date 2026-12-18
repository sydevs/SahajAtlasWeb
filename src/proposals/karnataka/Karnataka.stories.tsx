import type { ReactNode } from 'react'
import type { Story, StoryDefault } from '@ladle/react'

import { DEFAULT_INTRO } from './copy'
import { type Language } from './data'
import { FEEDBACK, type FeedbackId } from './feedback'
import { FeedbackNote } from './FeedbackNote'
import { KarnatakaPage, type KarnatakaPageProps } from './KarnatakaPage'

import { StorySection, StoryWrapper } from '@/components/ladle'

export default { title: 'Proposals / Karnataka' } satisfies StoryDefault

// Ladle reads each story's `meta` as written: it must be an object literal, never a shared constant.

/** The host page around the embed: its own header and copy, as on the Karnataka site. */
function HostPage({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-white text-[#1f1f1f]">
      <header className="sticky top-0 z-10 flex h-14 items-center border-b border-black/10 bg-white px-4 font-semibold">
        Sahaja Yoga Karnataka
      </header>
      <article className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6">
        <h1 className="font-semibold" style={{ fontSize: 30, lineHeight: 1.2 }}>
          Karnataka Meditation Centres
        </h1>
        {children}
        <p className="opacity-75">The host page&apos;s own copy continues below the widget.</p>
      </article>
    </div>
  )
}

const page = (points: FeedbackId[], props: KarnatakaPageProps = {}) => (
  <>
    <FeedbackNote points={points} />
    <HostPage>
      <KarnatakaPage {...props} />
    </HostPage>
  </>
)

type LanguageName = 'English' | 'ಕನ್ನಡ'
type Args = { language: LanguageName; intro: string }

const LANGUAGES: Record<LanguageName, Language> = { English: 'en', ಕನ್ನಡ: 'kn' }

const ARG_TYPES = {
  language: {
    name: 'Language',
    options: Object.keys(LANGUAGES),
    control: { type: 'radio' },
  },
  intro: {
    name: 'Intro (page setting)',
    control: { type: 'text' },
    description: 'The line above the search, set per page in the embed. Empty hides it.',
  },
} satisfies Story<Args>['argTypes']

/**
 * The Karnataka page feedback, point by point as it was numbered: where each stands, what the
 * proposal does, and which story shows it.
 */
export const Overview: Story = () => (
  <StoryWrapper>
    <StorySection
      description="A Ladle-only proposal: the centres are made up; the map, its bubbles, the filter questions and the list rows are the widget's own."
      title="Karnataka page feedback, point by point"
    >
      <ul className="flex flex-col gap-1 text-sm">
        {FEEDBACK.map(({ id, ask, status }) => (
          <li key={id}>
            <span className="font-semibold tabular-nums">{id}.</span> {ask}{' '}
            <span className="text-gray-11">· {status}</span>
          </li>
        ))}
      </ul>
    </StorySection>
    {FEEDBACK.map(({ id, ask, status, answer, stories }) => (
      <StorySection key={id} description={status} title={`${id}. ${ask}`}>
        <div className="flex max-w-3xl flex-col gap-2 text-sm">
          <p>{answer}</p>
          <p className="text-gray-11">Open: {stories.join(', ')}</p>
        </div>
      </StorySection>
    ))}
  </StoryWrapper>
)
Overview.storyName = 'Overview'

/**
 * Feedback 1, 2, 4, 5, 6, 7a and 7c. The whole proposal on a phone. Top to bottom: the instruction, one search box, Calendar and
 * Filters, a compact map of all of Karnataka, and the cities folded under "Search by city".
 * Try "Bangalore", "Mysore", "Manipal", "Jayanagar" or "5600"; open Filters; scroll down for
 * "Back to search". The centres are made up; the map, its bubbles and the filter questions are
 * the widget's own.
 */
export const Phone: Story<Args> = ({ language, intro }) =>
  page(['1', '2', '4', '5', '6', '7a', '7c'], { language: LANGUAGES[language], intro })
Phone.storyName = 'Phone'
Phone.meta = { width: 390 }
Phone.args = { language: 'English', intro: DEFAULT_INTRO.en }
Phone.argTypes = ARG_TYPES

/**
 * Feedback 3. Filters on a phone: a sheet from the bottom edge. The title and × stay at the top, the questions
 * scroll inside it, and "Clear all" and "Show N centres" stay at the bottom. Escape, the ×, a tap
 * outside or "Show" close it, and the page scrolls again.
 */
export const PhoneFilters: Story = () => page(['3'], { initialFiltersOpen: true })
PhoneFilters.storyName = 'Phone filters'
PhoneFilters.meta = { width: 390 }

/** Feedback 6. A PIN code search: "5600" finds Bengaluru and the centres whose PIN starts with it. */
export const PhoneSearchPin: Story = () => page(['6'], { initialQuery: '5600' })
PhoneSearchPin.storyName = 'Phone search by PIN'
PhoneSearchPin.meta = { width: 390 }

/** Feedback 6. An old city name: "Bangalore" finds Bengaluru and says why. */
export const PhoneSearchOldName: Story = () => page(['6'], { initialQuery: 'Bangalore' })
PhoneSearchOldName.storyName = 'Phone search by old name'
PhoneSearchOldName.meta = { width: 390 }

/** Feedback 5. "Search by city" opened. */
export const PhoneCities: Story = () => page(['5'], { initialCitiesOpen: true })
PhoneCities.storyName = 'Phone cities open'
PhoneCities.meta = { width: 390 }

/** Feedback 4 and 5. A city picked: the map zooms to it, and its centres list under the map. */
export const PhoneCity: Story = () => page(['4', '5'], { initialCityId: 'mysuru' })
PhoneCity.storyName = 'Phone city picked'
PhoneCity.meta = { width: 390 }

/**
 * Feedback 7b. In Kannada on the narrowest phone (320px): the placeholder is short enough to fit, and ends in
 * "…" rather than a cut-off letter if a font runs wider. The Kannada is machine-translated. The
 * filter questions stay English: they come from the widget's own wording.
 */
export const PhoneKannada: Story = () => page(['7b'], { language: 'kn' })
PhoneKannada.storyName = 'Phone Kannada 320px'
PhoneKannada.meta = { width: 320 }

/** Feedback 1, 2, 4 and 5. A computer: the search row across the top, the city list and the map side by side under it. */
export const Desktop: Story<Args> = ({ language, intro }) =>
  page(['1', '2', '4', '5'], { language: LANGUAGES[language], intro })
Desktop.storyName = 'Desktop'
Desktop.args = { language: 'English', intro: DEFAULT_INTRO.en }
Desktop.argTypes = ARG_TYPES
