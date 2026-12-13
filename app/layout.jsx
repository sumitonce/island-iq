import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import './style.css';
import { Shell } from './shell';

export const metadata = {
  title: { default: 'Island IQ · Fortnite Creative Intelligence', template: '%s · Island IQ' },
  description: 'Explore Fortnite Creative islands, track player engagement and see what is moving up the genre rankings.'
};

export default function Layout({ children }) {
  return <html lang="en"><body><Shell>{children}</Shell></body></html>;
}
