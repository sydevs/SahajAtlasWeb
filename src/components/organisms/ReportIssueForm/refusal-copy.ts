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
 * Our copy for each refusal the user-submissions intake can name — the report form's and the
 * add-a-class flow's alike — keyed by its machine-readable code. A total `Record` over the union,
 * as `RegistrationForm`'s own map is, so ADDING a code to `UserSubmissionErrorCode` fails the build
 * here instead of silently routing the new case to the generic "try again" sentence.
 *
 * Whether the sender can act on it decides the copy, not the HTTP status. `captcha_failed` resets
 * the challenge under the viewer, so its copy says to wait for it and re-send; `invalid_email` and
 * `disposable_email` name the address field, which the sender can change or clear; and
 * `urls_not_allowed` names the link in the body, because "wait for the security check" never helps.
 */
export const USER_SUBMISSION_REFUSAL_KEYS: Record<UserSubmissionErrorCode, TranslationKey> = {
  // The address and link refusals, in the words the registration form also uses (#259).
  ...INPUT_REFUSAL_KEYS,
  captcha_failed: 'common.form_errors.captcha',
  captcha_unavailable: 'common.form_errors.send_failed',
  content_unscannable: 'common.form_errors.send_failed',
}
