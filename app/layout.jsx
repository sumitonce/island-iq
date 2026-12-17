import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import './style.css';
import { ResearchProvider } from './research-store';
import { Shell } from './shell';

export const metadata = {
  title: { default: 'Island IQ · Fortnite Creative Intelligence', template: '%s · Island IQ' },
  description: 'Explore Fortnite Creative islands, track player engagement and see what is moving up the genre rankings.'
};

export default function Layout({ children }) {
  return <html lang="en"><body><ResearchProvider><Shell>{children}</Shell></ResearchProvider></body></html>;
}
