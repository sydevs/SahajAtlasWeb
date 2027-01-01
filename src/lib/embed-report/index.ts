/**
 * What this embed tells SahajCloud about itself: the readiness marker on the page, and one report
 * per page load. Not `@/lib/report`, which carries errors and "Report an issue".
 */
export { announceEmbed, releaseAnnouncement } from './announce'
export type { EmbedReport } from './body'
// The inline view imports `publishFit` from `./marker`: through here, its chunk splits worse.
export { clearReadiness } from './marker'
