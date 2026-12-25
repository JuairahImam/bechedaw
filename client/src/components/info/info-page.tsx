import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

import { buttonClasses } from '@/components/ui/button';

export function InfoPage({
  eyebrow,
  title,
  introduction,
  sections,
}: {
  eyebrow: string;
  title: string;
  introduction: string;
  sections: Array<{ title: string; text: string }>;
}) {
  return (
    <div className="page-wrap py-12 lg:py-16">
      <div className="mx-auto max-w-4xl">
        <header className="rounded-3xl border border-brand-100 bg-brand-50 p-7 sm:p-10">
          <p className="text-xs font-bold uppercase tracking-widest text-brand-700">{eyebrow}</p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-brand-950 sm:text-5xl">{title}</h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600">{introduction}</p>
        </header>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {sections.map((section) => (
            <section key={section.title} className="surface p-6">
              <h2 className="text-lg font-bold text-brand-950">{section.title}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">{section.text}</p>
            </section>
          ))}
        </div>
        <Link href="/listings" className={buttonClasses('primary', 'md', 'mt-6')}>
          Browse listings <ArrowRight className="size-4" />
        </Link>
      </div>
    </div>
  );
}
