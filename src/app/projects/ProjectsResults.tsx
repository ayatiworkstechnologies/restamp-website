'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Property } from '@/data/properties';
import { searchListings } from '@/lib/api/buyer';
import { cardToProperty } from '@/lib/api/mappers';

const PAGE_SIZE = 24;
const primaryAction = 'inline-flex min-h-11 items-center justify-center rounded-xl bg-[#087ed9] px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087ed9]';

type Results =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; items: Property[]; total: number };

function ProjectCard({ property }: { property: Property }) {
  const [failedImage, setFailedImage] = useState(false);
  const location = property.address || [property.locality, property.city].filter(Boolean).join(', ');

  return (
    <article className="min-w-0">
      <Link
        href={`/properties/${property.id}`}
        className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs hover:border-sky-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087ed9]"
      >
        <div className="flex aspect-[16/10] items-center justify-center bg-slate-100">
          {property.image && !failedImage ? (
            <img
              src={property.image}
              alt=""
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
              onError={() => setFailedImage(true)}
            />
          ) : (
            <span className="text-xs text-slate-500">No photo</span>
          )}
        </div>
        <div className="p-5 [overflow-wrap:anywhere]">
          <h2 className="text-lg font-bold leading-snug text-slate-900 group-hover:text-[#087ed9]">
            {property.name}
          </h2>
          {location && <p className="mt-1.5 text-sm text-slate-600">{location}</p>}
          {property.price && <p className="mt-3 text-lg font-bold text-slate-900">{property.price}</p>}
        </div>
      </Link>
    </article>
  );
}

export default function ProjectsResults({ locality, page }: { locality?: string; page: number }) {
  const [results, setResults] = useState<Results>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    void searchListings({ deal: 'BUY', construction_status: 'NEW_LAUNCH', locality }, page, PAGE_SIZE, controller.signal)
      .then(({ items, total }) => {
        if (!controller.signal.aborted) {
          setResults({ status: 'ready', items: items.map(cardToProperty), total });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setResults({ status: 'error' });
      });

    return () => controller.abort();
  }, [locality, page, attempt]);

  const pageLink = (targetPage: number) => {
    const query: Record<string, string> = {};
    if (locality) query.locality = locality;
    if (targetPage > 1) query.page = String(targetPage);
    return { pathname: '/projects', query };
  };

  if (results.status !== 'ready' || results.items.length === 0) {
    return (
      <section className="mt-7 flex min-h-56 flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-5 py-10 text-center shadow-xs sm:mt-9 sm:py-14">
        {results.status === 'loading' ? (
          <p role="status" className="text-sm font-medium text-slate-600">Loading new projects…</p>
        ) : results.status === 'error' ? (
          <>
            <div role="alert">
              <h2 className="text-lg font-bold text-slate-900 sm:text-xl">We couldn’t load new projects</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">Please try again in a moment.</p>
            </div>
            <button
              type="button"
              className={`mt-5 cursor-pointer ${primaryAction}`}
              onClick={() => {
                setResults({ status: 'loading' });
                setAttempt((current) => current + 1);
              }}
            >
              Try again
            </button>
          </>
        ) : (
          <>
            <div role="status">
              <h2 className="text-lg font-bold text-slate-900 sm:text-xl">No projects available right now</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">New projects will appear here once they become available.</p>
            </div>
            <Link href="/buy" className={`mt-5 ${primaryAction}`}>Explore Properties</Link>
            {page > 1 && <Link href={pageLink(1)} className="mt-4 text-sm font-semibold text-sky-700 hover:underline">Back to first page</Link>}
          </>
        )}
      </section>
    );
  }

  const hasNextPage = page * PAGE_SIZE < results.total;

  return (
    <div className="mt-7 sm:mt-9">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {results.items.map((property) => <ProjectCard key={property.id} property={property} />)}
      </div>
      {(page > 1 || hasNextPage) && (
        <nav aria-label="Projects pagination" className="mt-8 flex flex-wrap items-center justify-center gap-4 text-sm font-semibold">
          {page > 1 && <Link href={pageLink(page - 1)} className="text-sky-700 hover:underline">Previous</Link>}
          <span className="text-slate-600">Page {page}</span>
          {hasNextPage && <Link href={pageLink(page + 1)} className="text-sky-700 hover:underline">Next</Link>}
        </nav>
      )}
    </div>
  );
}
