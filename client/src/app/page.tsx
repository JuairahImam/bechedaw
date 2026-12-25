import ApiStatus from '@/components/api-status';

const features = [
  {
    title: "Community first",
    description:
      "A marketplace built around neighbours buying and selling directly with one another.",
  },
  {
    title: "Pre-owned, not second-class",
    description:
      "Give everyday items a longer life and find great value in things already made.",
  },
  {
    title: "Simple by design",
    description:
      "Clear listings and straightforward transactions, without the noise of big platforms.",
  },
];

export default function Home() {
  return (
    <main className="flex min-h-full flex-col bg-zinc-50 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50">
      <header className="border-b border-zinc-200 dark:border-zinc-800">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
          <span className="text-xl font-bold tracking-tight">Bechedaw</span>
          <span className="rounded-full border border-zinc-300 px-3 py-1 text-xs font-medium text-zinc-600 dark:border-zinc-700 dark:text-zinc-300">
            Coming soon
          </span>
        </div>
      </header>

      <section className="mx-auto w-full max-w-6xl flex-1 px-6 py-20 sm:py-28">
        <p className="text-sm font-semibold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
          Community marketplace
        </p>
        <h1 className="mt-4 max-w-3xl text-4xl font-bold tracking-tight sm:text-6xl">
          Give pre-owned things a second life.
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-8 text-zinc-600 dark:text-zinc-300">
          Bechedaw is a community-based buy-and-sell marketplace for pre-owned
          products. We are building the foundations now — listings, accounts and
          payments are coming in the next phases.
        </p>
      </section>

      <ApiStatus />

      <section className="border-t border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto grid max-w-6xl gap-8 px-6 py-14 sm:grid-cols-3">
          {features.map((feature) => (
            <div key={feature.title}>
              <h2 className="text-base font-semibold">{feature.title}</h2>
              <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
                {feature.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      <footer className="mx-auto w-full max-w-6xl px-6 py-8 text-sm text-zinc-500 dark:text-zinc-400">
        © Bechedaw. Built for the community.
      </footer>
    </main>
  );
}
