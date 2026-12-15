import type { DemoEdition } from './backend';
import { AGENTS_ORIGIN, OPS_ORIGIN } from './origins';

/** The strip above the console that says what this is, with the way to the other demo. */
export function showBanner(edition: DemoEdition): void {
  const banner = document.createElement('aside');
  banner.className = 'demo-banner';
  banner.setAttribute('aria-label', 'About this demo');
  const text = document.createElement('p');
  const lead = document.createElement('strong');
  lead.textContent = 'Demo with made-up data.';
  text.append(lead, ' Nothing here is a real server. Reload to start again.');
  const links = document.createElement('p');
  const link = (label: string, href: string) => Object.assign(document.createElement('a'), { textContent: label, href });
  links.append(
    edition === 'ops' ? link('See the Agent server', AGENTS_ORIGIN) : link('See the Ops server', OPS_ORIGIN),
    link('Install Hive', 'https://hivemagnus.com/'),
  );
  banner.append(text, links);
  document.body.prepend(banner);
  document.documentElement.dataset.demo = edition;
}
