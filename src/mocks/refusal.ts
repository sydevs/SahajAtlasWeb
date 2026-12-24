/**
 * For a story that needs SahajCloud to refuse a submission: a `beforeEach` that answers
 * `POST /user-submissions` with the 400 the write-guard sends, then puts the backend back.
 * `field` names the input the refusal is about, as SahajCloud does for an address or a link.
 */
export const refuseSubmissions = (code: string, field?: string) => () => {
  const answer = window.fetch

  window.fetch = async (input, init) => {
    const request = input instanceof Request ? input : undefined
    const method = init?.method ?? request?.method ?? 'GET'
    const url = request?.url ?? String(input)

    if (
      method === 'POST' &&
      new URL(url, window.location.href).pathname.endsWith('/user-submissions')
    ) {
      return new Response(
        JSON.stringify({ errors: [{ message: 'Refused.', data: { code, field } }] }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      )
    }

    return answer(input, init)
  }

  return () => {
    window.fetch = answer
  }
}
