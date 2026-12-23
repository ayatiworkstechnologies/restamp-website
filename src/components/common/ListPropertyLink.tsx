'use client';

import type { ComponentProps } from 'react';
import Link from 'next/link';
import { OWNER_ADD_PROPERTY_HREF } from '@/lib/listPropertyNav';

type ListPropertyLinkProps = Omit<ComponentProps<typeof Link>, 'href'>;

/**
 * Shared link for "List Your Property" CTAs rendered inside Server or Client
 * Components. Always targets the centralized `/owner/dashboard/add-property` route.
 */
export default function ListPropertyLink(props: ListPropertyLinkProps) {
  return <Link href={OWNER_ADD_PROPERTY_HREF} {...props} />;
}
