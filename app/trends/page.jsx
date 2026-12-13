import { Trends } from '../views';
import snapshot from '../../lib/snapshot.json';
export const metadata = { title: 'Trend radar' };
export default async function Page({ searchParams }) {
  const { view } = await searchParams;
  return <Trends initial={snapshot} view={view}/>;
}
