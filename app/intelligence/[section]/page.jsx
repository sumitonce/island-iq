import { notFound } from 'next/navigation';
import { Intelligence } from '../../intelligence-ui';
import { sections } from '../../../lib/intelligence/sections.mjs';

export async function generateMetadata({ params }) {
  const { section } = await params;
  return { title: sections[section] || 'Market intelligence' };
}

export default async function Page({ params, searchParams }) {
  const { section } = await params;
  if (!Object.hasOwn(sections, section)) notFound();
  const query = await searchParams;
  return <Intelligence key={section + JSON.stringify(query)} section={section} query={query}/>;
}
