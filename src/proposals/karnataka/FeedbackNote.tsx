import { FEEDBACK, type FeedbackId } from './feedback'

/**
 * The strip above a Karnataka story: which feedback points it shows, and where each stands. Outside
 * the host page, so it never reads as part of the proposal itself.
 */
export function FeedbackNote({ points }: { points: FeedbackId[] }) {
  const shown = FEEDBACK.filter(({ id }) => points.includes(id))

  return (
    <aside className="border-b border-divider bg-gray-2 px-4 py-3 text-sm text-foreground">
      <p className="font-semibold">Feedback shown here</p>
      <ul className="mt-1 flex flex-col gap-0.5">
        {shown.map(({ id, ask, status }) => (
          <li key={id}>
            <span className="font-semibold tabular-nums">{id}.</span> {ask}{' '}
            <span className="text-gray-11">· {status}</span>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-gray-11">Details for all seven points: the Overview story.</p>
    </aside>
  )
}
