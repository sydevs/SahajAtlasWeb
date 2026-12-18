// The Karnataka page feedback, point by point as it was numbered, and what this proposal does about
// each. The Ladle stories show it: a strip above each story, and the Overview story in full.

export type FeedbackId = '1' | '2' | '3' | '4' | '5' | '6' | '7a' | '7b' | '7c'

export type Feedback = {
  id: FeedbackId
  /** The request, shortened. */
  ask: string
  status: 'Done' | 'Partly' | 'Done, check on the live page'
  /** What the proposal does, and what it leaves open. */
  answer: string
  /** The story names that show it. */
  stories: string[]
}

export const FEEDBACK: readonly Feedback[] = [
  {
    id: '1',
    ask: 'Search, Calendar and Filters above the map',
    status: 'Done',
    answer:
      'The order is now: instruction, search, Calendar and Filters, map, city list. On a computer the search row runs across the top, with the list and the map side by side under it.',
    stories: ['Phone', 'Desktop'],
  },
  {
    id: '2',
    ask: 'A clear instruction above the search, reusable on every page',
    status: 'Done',
    answer:
      'The default line is “Search by location or use filters to find a meditation centre near you.” Each page can change it or hide it (the Intro control on Phone and Desktop). Still to decide: whether a page sets it in its embed code or in SahajCloud.',
    stories: ['Phone', 'Desktop'],
  },
  {
    id: '3',
    ask: 'Filters on a phone: scrollable, and always closable',
    status: 'Done, check on the live page',
    answer:
      'A sheet from the bottom edge. The title and × stay at the top, the questions scroll inside it, and “Clear all” and “Show N centres” stay at the bottom. Escape, the ×, a tap outside or “Show” close it, and the page scrolls again. Today’s filter popup already scrolls and shows its × in Ladle, so the locked screen probably comes from the live page itself: it needs a check on a real phone.',
    stories: ['Phone filters'],
  },
  {
    id: '4',
    ask: 'The first map view shows the whole region and its centres',
    status: 'Done',
    answer:
      'The map opens on all of Karnataka, outlined, with the rest faded. The centre bubbles merge and split as on the live map. Today a region page frames only the area its classes cover, which leaves the north of the state out.',
    stories: ['Phone', 'Desktop'],
  },
  {
    id: '5',
    ask: 'The city list folded under “Search by city”',
    status: 'Done',
    answer:
      'Folded on a phone, open beside the map on a computer. Picking a city zooms the map to it and lists its centres, with “Back to all of Karnataka”.',
    stories: ['Phone cities open', 'Phone city picked'],
  },
  {
    id: '6',
    ask: 'Shorter search wording; search by city, centre, address and PIN code',
    status: 'Partly',
    answer:
      'The placeholder is “City, centre or PIN code”: the suggested “Search city or meditation centre…” is cut off on a 390px phone. It finds a city by its name, old name (Bangalore, Mysore) or Kannada name, a centre by its area or street, and centres by PIN code, and each answer says why it matched. Partly: here it searches made-up centres. The real search needs SahajCloud to search venues and addresses, and a PIN code with no centre needs a map lookup to show the nearest ones.',
    stories: ['Phone search by PIN', 'Phone search by old name'],
  },
  {
    id: '7a',
    ask: 'The scroll-to-top button covers the Mysore count',
    status: 'Partly',
    answer:
      'That button is probably the site theme’s, not the widget’s: WordPress themes put one in the bottom-right corner, where the counts are, and the widget cannot move it. The site’s theme settings can turn it off or move it. The widget’s own “Back to search” shows only once the search has scrolled out of view, sits in the middle, and the list leaves room under its last row. The folded city list also makes the page much shorter.',
    stories: ['Phone'],
  },
  {
    id: '7b',
    ask: 'The Kannada placeholder fits on a phone',
    status: 'Done',
    answer:
      'Shorter Kannada wording fits at 320px, and ends in “…” rather than a cut-off letter if a font runs wider. The Kannada is machine-translated: a Kannada speaker should check it.',
    stories: ['Phone Kannada 320px'],
  },
  {
    id: '7c',
    ask: 'A more compact phone map',
    status: 'Done',
    answer:
      'About 250px tall on a typical phone (200–250px), against about 280px today (180–320px), and it still shows the whole state.',
    stories: ['Phone'],
  },
]
