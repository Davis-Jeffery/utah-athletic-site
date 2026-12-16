// The Affiliate inquiry form on /network/ (#affiliate), reached from the card beside the map. It saves
// an `affiliate` submission and emails Network page > Become an affiliate > Who gets inquiries.
import React from 'react';
import { Field, FormGuard, Sent, SubmitButton, useSubmit } from './ui.jsx';

export default function AffiliateForm() {
  const f = useSubmit({ form: 'affiliate' });
  if (f.sent) {
    const who = f.result?.contact;
    return <Sent head="Inquiry received." copy={`Thanks for reaching out. ${who ? `${who} will` : 'Our team will'} get back to you within 48 hours.`} again="Send another" onAgain={f.reset} />;
  }
  return (
    <form onSubmit={f.onSubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,220px),1fr))', gap: '12px', alignContent: 'start' }}>
      <Field label="Contact name"><input className="ua-input" name="name" required autoComplete="name" placeholder="First and last" /></Field>
      <Field label="Club name"><input className="ua-input" name="club" required autoComplete="organization" /></Field>
      <Field label="Location" style={{ gridColumn: '1 / -1' }}><input className="ua-input" name="location" required placeholder="City, state or country" /></Field>
      <Field label="Email"><input className="ua-input" name="email" required type="email" autoComplete="email" placeholder="you@club.com" /></Field>
      <Field label="Phone number"><input className="ua-input" name="phone" required type="tel" autoComplete="tel" placeholder="(801) 555-0123" /></Field>
      <div style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <FormGuard error={f.error} />
        <SubmitButton busy={f.busy}>{f.busy ? 'Sending…' : 'Send inquiry'}</SubmitButton>
      </div>
    </form>
  );
}
