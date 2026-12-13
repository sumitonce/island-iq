import { Overview } from './views';
import snapshot from '../lib/snapshot.json';
export default function Page() { return <Overview initial={snapshot}/>; }
