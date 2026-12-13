import { Island } from '../../views';
export async function generateMetadata({ params }) {
  const { code } = await params;
  return { title: 'Island ' + code };
}
export default async function Page({ params }) {
  const { code } = await params;
  return <Island code={code}/>;
}
