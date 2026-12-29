'use client';

import { type FormEvent, useRef, useState } from 'react';
import { track } from '@/lib/analytics';
import { type Topic, isTopic, limits, positions, topics } from '@/lib/contact';

export function ContactForm({ initial }: { initial?: Topic }) {
  const [topic, setTopic] = useState<Topic | ''>(initial ?? '');
  const [message, setMessage] = useState<string>(initial ? topics[initial].template : '');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  const submission = useRef({ content: '', id: '' });

  function chooseTopic(next: string) {
    if (!isTopic(next)) return;
    // keep anything the visitor has written
    if (!message.trim() || (topic && message === topics[topic].template))
      setMessage(topics[next].template);
    setTopic(next);
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === 'sending') return;
    if (topic && message.trim() === topics[topic].template.trim()) {
      setError('Please fill in the message.');
      return;
    }
    const form = new FormData(event.currentTarget);
    // same content, same id: a retry cannot send the message twice
    const content = JSON.stringify([...form]);
    if (submission.current.content !== content)
      submission.current = { content, id: crypto.randomUUID() };
    form.set('id', submission.current.id);

    setError('');
    setState('sending');
    try {
      const response = await fetch('/api/contact', { method: 'POST', body: form });
      if (response.ok) {
        track('contact_message_sent', { topic });
        return setState('sent');
      }
      const body = await response.json().catch(() => null);
      setError(body?.error ?? 'Your message could not be sent. Please try again.');
    } catch {
      setError('Your message could not be sent. Please check your connection.');
    }
    setState('idle');
  }

  if (state === 'sent')
    return (
      <p className="contact-sent" role="status">
        Your message has been sent. We will reply by email.
      </p>
    );

  return (
    <form className="contact-form" method="post" action="/api/contact" onSubmit={send}>
      <label>
        Name
        <input name="name" required maxLength={limits.name} autoComplete="name" />
      </label>
      <label>
        Email
        <input name="email" type="email" required maxLength={limits.email} autoComplete="email" />
      </label>
      <label>
        Institution
        <input
          name="institution"
          required
          maxLength={limits.institution}
          autoComplete="organization"
        />
      </label>
      <label>
        Position
        <select name="position" required defaultValue="">
          <option value="" disabled>
            Select
          </option>
          {positions.map((position) => (
            <option key={position}>{position}</option>
          ))}
        </select>
      </label>
      <label className="wide">
        Subject
        <select
          name="topic"
          required
          value={topic}
          onChange={(event) => chooseTopic(event.target.value)}
        >
          <option value="" disabled>
            Select
          </option>
          {Object.entries(topics).map(([key, { label }]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="wide">
        Message
        <textarea
          name="message"
          required
          rows={11}
          maxLength={limits.message}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
      </label>
      <label className="trap" aria-hidden="true">
        Leave this empty
        <input name="leave_empty" tabIndex={-1} autoComplete="off" />
      </label>
      <div className="wide">
        <button className="button" type="submit" disabled={state === 'sending'}>
          {state === 'sending' ? 'Sending' : 'Send message'}
        </button>
        <p role="alert">{error}</p>
      </div>
    </form>
  );
}
