import type { Metadata } from 'next';
import MethodPage from '@/components/MethodPage';
import { methodMetadata } from '@/lib/method-copy';

export const metadata: Metadata = methodMetadata('en');

export default function Page() {
  return <MethodPage lang="en" />;
}
