import type { Metadata } from 'next';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import ProjectsResults from './ProjectsResults';

export const metadata: Metadata = {
  title: 'New Projects | Restamp',
  description: 'Upcoming verified developer projects on Restamp.',
};

type ProjectsPageProps = {
  searchParams: Promise<{ locality?: string | string[]; page?: string | string[] }>;
};

export default async function ProjectsPage({ searchParams }: ProjectsPageProps) {
  const params = await searchParams;
  const localityParam = Array.isArray(params.locality) ? params.locality[0] : params.locality;
  const locality = localityParam?.trim().slice(0, 255) || undefined;
  const requestedPage = typeof params.page === 'string' && /^\d+$/.test(params.page)
    ? Number(params.page)
    : 1;
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  return (
    <>
      <Header />
      <main className="min-h-[65vh] bg-slate-50 py-10 sm:py-14 lg:py-16">
        <div className="container-site">
          <h1 className="section-title">New Projects</h1>
          <p className="mt-3 break-words text-sm leading-relaxed text-slate-600 sm:text-base">
            {locality
              ? `Upcoming developer projects in ${locality} on Restamp.`
              : 'Upcoming developer projects on Restamp.'}
          </p>
          <ProjectsResults key={JSON.stringify([locality, page])} locality={locality} page={page} />
        </div>
      </main>
      <Footer />
    </>
  );
}
