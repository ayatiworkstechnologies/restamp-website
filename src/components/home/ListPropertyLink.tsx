"use client";

import { useEffect, useState, type ComponentProps } from 'react';
import Link from 'next/link';
import { getSession } from '@/lib/api/session';

/** "List Your Property" link: owners go straight to Add Property, everyone else to /sell (login + plan). */
export default function ListPropertyLink(props: Omit<ComponentProps<typeof Link>, 'href'>) {
  const [href, setHref] = useState('/sell');
  useEffect(() => {
    if (getSession()?.role === 'OWNER') setHref('/owner/dashboard/add-property');
  }, []);
  return <Link href={href} {...props} />;
}
