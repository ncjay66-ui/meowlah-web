import type { Metadata } from 'next';
import ScanLabelPage from '@/components/ScanLabelPage';
import { scanMetadata } from '@/lib/scan-metadata';

export const metadata: Metadata = scanMetadata('en');

export default function Page() {
  return <ScanLabelPage lang="en" />;
}
