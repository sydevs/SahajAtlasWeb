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
