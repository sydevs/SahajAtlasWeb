import type { ReactNode } from 'react'

/** Whether this library was built with a Mapbox token. CI's is not. */
export const hasMapboxToken = Boolean(import.meta.env.VITE_MAPBOX_ACCESSTOKEN)

/** Draws a Mapbox surface where the library has a token, and says how to get one where it has not. */
export const NeedsToken = ({ what, children }: { what: string; children: ReactNode }) =>
  hasMapboxToken ? (
    children
  ) : (
    <div className="max-w-md rounded-lg border border-gray-6 p-4 text-sm text-gray-11">
      Set <code>VITE_MAPBOX_ACCESSTOKEN</code> in <code>.env.local</code> to preview the {what}.
    </div>
  )
