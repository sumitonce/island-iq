import { Suspense } from 'react';
import { Directory } from '../views';
export const metadata = { title: 'Island explorer' };
export default function Page() { return <Suspense><Directory/></Suspense>; }
