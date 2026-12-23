import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Login | Restamp',
  description: 'Log in to Restamp with your email address to access your Buyer or Owner account.',
};

export default function LoginLayout({ children }: { children: ReactNode }) {
  return children;
}
