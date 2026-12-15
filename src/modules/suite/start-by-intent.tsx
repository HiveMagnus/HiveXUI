import { ProductLocation, remoteProduct } from '@lib/product-location';
import { buttonClass, Panel } from '@ui';
import { RecentWork } from '@edition/overview';
import { crossLink, linkTo } from '../../lib/routes';
import { productInstalled } from '../../lib/runtime';
import type { OverviewRow } from './index';

const starter = 'https://hivemagnus.com/#build-agent';
const exercise = 'https://hivemagnus.com/#improve-agent';
const intentNames = { build: 'Build an agent', run: 'Run my agents', improve: 'Improve an agent' };

/** The intent travels in the address so it survives reload and the suite sign-in round trip. */
export function StartByIntent({ admin, rows = [] }: { admin: boolean; rows?: readonly OverviewRow[] }) {
  const intent = new URLSearchParams(globalThis.location?.search).get('intent');
  const managed = productInstalled('magnus');
  const studio = productInstalled('ardentstudio');
  const denied = (key:string) => rows.some(r=>r.key===key && r.state==='denied');
  const setup = linkTo('hive', 'setup', { intent: intent ?? 'run' });
  const hosts = crossLink('magnus', '/nodes');
  const newAgent = managed && !denied('magnus') ? crossLink('magnus', '/ardent/profiles', { create: '1' }) : null;
  return <Panel title="What would you like to do?">
    <nav aria-label="Agent workflows" className="flex flex-wrap gap-4">
      {Object.entries(intentNames).map(([key, name]) =>
        <a key={key} aria-current={key === intent ? 'page' : undefined} href={linkTo('hive', 'hive', { intent: key })}>{name}</a>)}
    </nav>
    {intent === 'build' ? <div className="grid gap-3">
      {newAgent ? (admin
        ? <><p>Create an agent on one of your Agent servers. You choose the server, a model and the agent's name, and it starts there.</p>
          <p><a className={buttonClass({ variant: 'primary' })} href={newAgent}>New Agent</a></p></>
        : <p>An administrator can create agents on your Agent servers under Magnus, Ardent profiles.</p>) : null}
      <h4 className="mt-2">{newAgent ? 'Or try one on your own computer' : 'Try one on your own computer'}</h4>
      <p>Use Node.js and your tool-capable model endpoint to produce a cited upgrade brief. The starter creates a temporary Ardent profile.</p>
      <p>If you have no model endpoint yet, start a compatible model server. Check its model listing and copy the loaded model ID into the starter.</p>
      <a href={starter}>Open the editable starter</a>
    </div> : null}
    {intent === 'run' ? <div>
      {managed && denied('magnus') ? <p>Your sign-in lacks fleet access. Ask your Magnus administrator for access to the enrolled host.</p> : managed ? <><p>Choose an enrolled host to see its agents and their work.</p>{hosts && <a href={hosts}>Open fleet hosts</a>}</>
        : remoteProduct('magnus') ? <ProductLocation product="magnus" /> : <p>Magnus is needed to manage hosts from this installation. {admin ? <a href={setup}>Review installation setup</a> : 'Ask an installation administrator to add Magnus and grant fleet access.'}</p>}
    </div> : null}
    {intent === 'improve' ? <div>
      {studio && managed && (denied('ardentstudio') || denied('magnus')) ? <p>Ask the installation administrator for Studio project and managed profile access, or use the example below.</p> : studio && managed && RecentWork ? <RecentWork /> : remoteProduct('ardentstudio') ? <ProductLocation product="ardentstudio" /> : <p>Project investigations use Studio and Magnus. {admin ? <a href={setup}>Review installation setup</a> : 'An installation administrator can enable them.'}</p>}
      <p><a href={exercise}>Try the release-brief exercise</a></p>
    </div> : null}
  </Panel>;
}
