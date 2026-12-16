import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { allowedLivePreviewPaths } from '@/lib/live-preview'
import { isCanonicalPath } from '@/lib/shape'

/**
 * Keeps the preview pinned to the previewed doc: navigation outside the
 * allowed set — a dismissed drawer stranding on a parent, a button-driven
 * route change — snaps back to `previewPath`.
 *
 * The condition is what keeps it off a legitimate register drawer. An
 * unconditional effect with `navigate` in its dependencies would snap
 * register straight back, since react-router recreates `navigate` on each
 * navigation.
 */
export function useLivePreviewRouteLock(previewPath: string, kind: 'event' | 'region'): void {
  const navigate = useNavigate()
  const { pathname } = useLocation()

  useEffect(() => {
    // This compares decoded values. `pathname` is percent-encoded for
    // accented slugs (for example, `/li%C3%A8ge/...`), while the allowed
    // set is decoded, built from webPath. So a raw `includes` would miss,
    // and snap every accented-slug preview back on each navigation.
    const allowed = allowedLivePreviewPaths(previewPath, kind)

    if (!allowed.some((path) => isCanonicalPath(pathname, path))) {
      navigate(previewPath, { replace: true })
    }
  }, [pathname, previewPath, kind, navigate])
}
