import { redirect } from 'next/navigation';
import { OWNER_ADD_PROPERTY_HREF } from '@/lib/listPropertyNav';

export const metadata = {
  title: 'List Your Property | Property Studio | Restamp',
  description:
    'Complete your property listing with accurate location, specifications, and pricing to publish as Owner or Mediator with 0% Restamp platform fee.',
};

export default function PostPropertyPage() {
  redirect(OWNER_ADD_PROPERTY_HREF);
}
