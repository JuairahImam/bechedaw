'use client';

import { useState, type FormEvent } from 'react';

export function Newsletter() {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
  };
  return (
    <section className="page-wrap pb-8">
      <div className="flex flex-col gap-4 rounded-2xl border border-brand-100 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="font-bold text-brand-950">Marketplace newsletter</h3>
          <p className="mt-1 text-xs text-slate-500">Subscription preview</p>
        </div>
        <form onSubmit={submit} className="flex flex-wrap gap-2">
          <label className="sr-only" htmlFor="newsletter-email">Email address</label>
          <input id="newsletter-email" type="email" required value={email} onChange={(event) => { setEmail(event.target.value); setSubmitted(false); }} className="input-base w-auto" placeholder="Email address" />
          <button className="rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800">Subscribe</button>
          {submitted ? <p role="status" className="w-full text-xs text-brand-700">Newsletter subscriptions are not enabled yet.</p> : null}
        </form>
      </div>
    </section>
  );
}
