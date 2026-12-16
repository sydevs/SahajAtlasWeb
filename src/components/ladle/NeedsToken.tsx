/** What a Mapbox surface shows in a library built without a token, as CI's is. */
export const NeedsToken = ({ what }: { what: string }) => (
  <div className="max-w-md rounded-lg border border-gray-6 p-4 text-sm text-gray-11">
    Set <code>VITE_MAPBOX_ACCESSTOKEN</code> in <code>.env.local</code> to preview the {what}.
  </div>
)
