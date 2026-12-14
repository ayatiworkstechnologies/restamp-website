import type { Metadata } from 'next';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import AccountDeletionClient from '@/components/legal/AccountDeletionClient';
import { LEGAL } from '@/lib/legal-entity';

export const metadata: Metadata = {
  title: 'Account Deletion | Restamp',
  description:
    'Permanently delete your Restamp account and associated personal data online or from the Restamp mobile app, including data retention disclosures.',
};

export default function AccountDeletionPage() {
  return (
    <>
      <Header />
      <main className="bg-slate-50 min-h-[75vh]">
        <section className="border-b border-slate-100 bg-gradient-to-br from-sky-50 to-white">
          <div className="container-site py-12 sm:py-16">
            <p className="eyebrow">Privacy &amp; Data Rights</p>
            <h1 className="section-title mt-2">Restamp Account Deletion</h1>
            <p className="mt-3 max-w-2xl text-sm text-slate-600">
              Website: <a href={LEGAL.websiteUrl} className="text-[#087ed9] underline underline-offset-2">{LEGAL.websiteUrl}</a> ·
              Android App: <strong>Restamp</strong> (<code>{LEGAL.apps.bundleId}</code>) ·
              Operator: <strong>{LEGAL.legalName}</strong>
            </p>
          </div>
        </section>

        <div className="container-site grid gap-8 py-10 sm:py-14 lg:grid-cols-[1.05fr_1fr] items-start">
          {/* Interactive deletion request form */}
          <AccountDeletionClient />

          {/* Google Play & DPDP compliant instructions and data retention breakdown */}
          <article className="rounded-2xl border border-slate-100 bg-white p-6 sm:p-8 text-[14.5px] leading-7 text-slate-600 space-y-6">
            <section>
              <h2 className="text-lg font-bold text-slate-900">How to Delete Your Restamp Account</h2>
              <h3 className="mt-3 text-sm font-semibold text-slate-900">Option A — Inside the Restamp Android App or Website Profile</h3>
              <ol className="mt-1.5 list-decimal pl-5 space-y-1 text-sm">
                <li>Open <strong>Restamp</strong> and go to <strong>Profile</strong>.</li>
                <li>Select <strong>Delete Account</strong> under Settings &amp; Account.</li>
                <li>Review the deletion &amp; retention summary, request the 6-digit email verification code, and type <code>DELETE</code> to confirm.</li>
              </ol>

              <h3 className="mt-4 text-sm font-semibold text-slate-900">Option B — Online Without the App</h3>
              <ol className="mt-1.5 list-decimal pl-5 space-y-1 text-sm">
                <li>Enter your registered email address in the form on this page and click <strong>Send Verification Code</strong>.</li>
                <li>Enter the 6-digit OTP emailed to you and type <code>DELETE</code> to confirm permanent deletion.</li>
              </ol>
            </section>

            <section>
              <h2 className="text-lg font-bold text-slate-900">What Data Is Deleted or Anonymized</h2>
              <ul className="mt-2 list-disc pl-5 space-y-1.5 text-sm">
                <li><strong>Erased immediately:</strong> Your name, email address, mobile number, linked login identities, active sessions and refresh tokens, push notification tokens, saved/viewed property history, unsubmitted property drafts, and uploaded listing media/documents. Both your registered email address and phone number are released immediately for new registrations.</li>
                <li><strong>Listings &amp; subscriptions:</strong> Your property listings are unpublished and closed immediately, with contact numbers and exact coordinates scrubbed. Active subscriptions and Dealer PIN/area entitlements are cancelled immediately.</li>
                <li><strong>Anonymized threads:</strong> Existing enquiries and conversation messages shared with another user display as <strong>&ldquo;Deleted User&rdquo;</strong> so their record stays readable without exposing your identity or contact details.</li>
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-bold text-slate-900">Records Retained for Legal &amp; Accounting Compliance</h2>
              <ul className="mt-2 list-disc pl-5 space-y-1.5 text-sm">
                <li><strong>Payments, GST Tax Invoices &amp; Refunds:</strong> Retained only for the period required under applicable Indian tax, GST, and accounting laws for statutory bookkeeping and dispute resolution (schedule subject to formal legal review).</li>
                <li><strong>Security &amp; Deletion Audit Reference:</strong> Non-PII completion reference (<code>DEL-...</code>) and security audit timestamps retained only as needed for fraud prevention and proof of deletion (schedule subject to formal legal review); OTPs, tokens, and plaintext emails/phones are never kept.</li>
              </ul>
            </section>

            <section className="border-t border-slate-100 pt-5 text-xs text-slate-500">
              <p>
                Need assistance or cannot access your registered email? Contact our Grievance Officer / Privacy Support at{' '}
                <a href={`mailto:${LEGAL.supportEmail}?subject=${encodeURIComponent('Restamp Account Deletion Help')}`} className="text-[#087ed9] underline">
                  {LEGAL.supportEmail}
                </a>
                {' '}or review our <Link href="/privacy-policy" className="text-[#087ed9] underline">Privacy Policy</Link>.
              </p>
            </section>
          </article>
        </div>
      </main>
      <Footer />
    </>
  );
}
