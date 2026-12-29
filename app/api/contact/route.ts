import { isTopic, limits, positions, topics } from '@/lib/contact';

const from = 'Caterpillar Project website <website@caterpillarproject.org>';
// The project's Resend inbox. CONTACT_TO_EMAIL replaces it: one address, or several with commas.
const inbox = 'contact@caterpillarproject.org';
const failure = 'Your message could not be sent. Please try again later, or use Slack.';

// Slows down repeat senders. Each server instance keeps its own count.
const hour = 60 * 60 * 1000;
const perHour = 5;
const sent = new Map<string, number[]>();

function tooMany(ip: string) {
  const now = Date.now();
  for (const [key, times] of sent) if (now - times[times.length - 1] > hour) sent.delete(key);
  const recent = (sent.get(ip) ?? []).filter((time) => now - time < hour);
  if (recent.length >= perHour) return true;
  sent.set(ip, [...recent, now]);
  return false;
}

const reply = (status: number, error?: string) =>
  Response.json(error ? { error } : { ok: true }, { status });

export async function POST(request: Request) {
  const response = await send(request);
  if (!request.headers.get('accept')?.includes('text/html')) return response;
  // sent without JavaScript, so the browser shows this response as a page
  const { error } = await response.json();
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Contact | Caterpillar Project</title><body style="font:16px/1.6 sans-serif;max-width:36em;margin:4em auto;padding:0 1em"><p>${error ?? 'Your message has been sent. We will reply by email.'}</p><p>${error ? 'Go back in your browser to change your message.' : '<a href="/">Back to the website</a>'}</p>`,
    { status: response.status, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  );
}

async function send(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get('host'))
    return reply(403, 'Please use the form on the website.');
  if (Number(request.headers.get('content-length')) > 50_000)
    return reply(413, 'Your message is too long.');

  const form = await request.formData().catch(() => null);
  if (!form) return reply(400, 'The form could not be read.');
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim() : '';
  };
  const line = (name: string) => text(name).replace(/\s+/g, ' ');

  // Hidden from people, so only bots fill it in.
  if (text('leave_empty')) return reply(200);

  const name = line('name');
  const email = text('email');
  const institution = line('institution');
  const position = text('position');
  const topic = text('topic');
  const message = text('message');

  if (!name || !email || !institution || !message)
    return reply(400, 'Please fill in every field.');
  if (!isTopic(topic) || !(positions as readonly string[]).includes(position))
    return reply(400, 'Please choose a subject and a position.');
  if (!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email))
    return reply(400, 'Please check your email address.');
  if (
    name.length > limits.name ||
    email.length > limits.email ||
    institution.length > limits.institution ||
    message.length > limits.message
  )
    return reply(400, 'One of the fields is too long.');
  if (message === topics[topic].template.trim())
    return reply(400, 'Please fill in the message.');

  const key = process.env.RESEND_API_KEY;
  const to = (process.env.CONTACT_TO_EMAIL || inbox)
    .split(',')
    .map((address) => address.trim())
    .filter(Boolean);
  if (!key || !to.length) {
    console.error('Contact form: RESEND_API_KEY is not set, or CONTACT_TO_EMAIL is invalid');
    return reply(500, failure);
  }

  if (tooMany(request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown'))
    return reply(429, 'Too many messages from your network. Please try again in an hour.');

  const id = text('id');
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        // a retry of the same submission is not sent twice
        ...(/^[\w-]{10,64}$/.test(id) && { 'Idempotency-Key': `contact/${id}` }),
      },
      body: JSON.stringify({
        from,
        to,
        reply_to: email,
        subject: `[Caterpillar] ${topics[topic].label}: ${name}`,
        text: [
          `Name: ${name}`,
          `Email: ${email}`,
          `Institution: ${institution}`,
          `Position: ${position}`,
          `Subject: ${topics[topic].label}`,
          '',
          message,
        ].join('\n'),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return reply(200);
    console.error('Contact form: Resend returned', response.status, await response.text());
  } catch (error) {
    console.error('Contact form: Resend could not be reached', error);
  }
  return reply(502, failure);
}
