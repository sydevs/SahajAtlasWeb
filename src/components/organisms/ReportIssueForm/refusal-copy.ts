import type { TranslationKey } from '@/types/i18next'
import type { UserSubmissionErrorCode } from '@/config/api/mutate'

/**
 * The refusals a visitor fixes by changing what they typed.
 *
 * One intake judges an address and a link the same way whichever form sent them, so both forms
 * say the same sentence for each (#259). `RegistrationForm` spreads this into its own map, so
 * neither form can reword one of these alone. Since #559 the captcha sentences are shared the
 * same way, under `common.form_errors.*`, which leaves each form only its own verbs.
 */
export const INPUT_REFUSAL_KEYS = {
  invalid_email: 'common.form_errors.email',
  disposable_email: 'common.form_errors.disposable_email',
  urls_not_allowed: 'common.form_errors.urls_not_allowed',
} as const satisfies Partial<Record<UserSubmissionErrorCode, TranslationKey>>

/**
 * This is our copy for each refusal the user-submissions intake can name — the report form's and
 * the add-a-class flow's, which send to it alike — keyed by its
 * machine-readable code. It is a total `Record` over the union — exactly as
 * `RegistrationForm`'s own map does. So ADDING a code to `UserSubmissionErrorCode` fails
 * the build here, instead of silently routing the new case to the generic
 * "try again" sentence.
 *
 * Two of these six are actionable by the sender, and three are not. That is
 * what decides the copy, rather than the HTTP status:
 *
 * - `captcha_failed` — the token was forged, expired, or already redeemed.
 *   The challenge has been reset under the viewer by then, so the copy
 *   tells them to wait for it and re-send, rather than offering the email
 *   escape.
 * - `captcha_unavailable` and `content_unscannable` take the generic
 *   sentence — see `UserSubmissionErrorCode`.
 * - `invalid_email` and `disposable_email` — the address. Both name the
 *   field, because the sender can change it, or clear it, since the
 *   address is optional.
 * - `urls_not_allowed` — a link in the message body. This is actionable,
 *   and worth saying precisely. The generic "wait for the security check"
 *   is actively misleading here, since waiting will never help.
 */
export const USER_SUBMISSION_REFUSAL_KEYS: Record<UserSubmissionErrorCode, TranslationKey> = {
  // The address and link refusals, in the words the registration form also uses (#259).
  ...INPUT_REFUSAL_KEYS,
  captcha_failed: 'common.form_errors.captcha',
  captcha_unavailable: 'common.form_errors.send_failed',
  content_unscannable: 'common.form_errors.send_failed',
}
