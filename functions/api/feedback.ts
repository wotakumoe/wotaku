const UPSTREAM = 'https://wotaku-feedback.duckling.workers.dev/api/feedback'

export async function onRequestPost({
  request
}: {
  request: Request
}): Promise<Response> {
  const upstream = await fetch(UPSTREAM, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: await request.text()
  })

  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      'Content-Type': upstream.headers.get('Content-Type') ?? 'application/json',
      'Cache-Control': 'no-store'
    }
  })
}
