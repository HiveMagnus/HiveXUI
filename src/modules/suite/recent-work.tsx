// The overview's link into the person's latest finished Studio task. Only an edition with Studio
// imports this file (src/editions).
import { useEffect, useState } from 'react';
import { projectHref } from '../studio/routes';

export function RecentWork() {
  const [link, setLink] = useState<{ href: string; label: string }>();
  const [status, setStatus] = useState('Checking your recent projects…');
  useEffect(() => {
    const abort = new AbortController();
    async function find() {
      const { listProjects, listTasks } = await import('../studio/api/endpoints');
      const projects = await listProjects({ status: 'active' }, abort.signal);
      const ordered = [...projects].sort((a,b)=>b.updated_at.localeCompare(a.updated_at));
      for (const project of ordered) {
        if (abort.signal.aborted) return;
        const tasks = await listTasks(project.id, { state: 'finished' }, abort.signal);
        if (abort.signal.aborted) return;
        const recent = [...tasks].sort((a,b)=>b.updated_at.localeCompare(a.updated_at))
          .find(task => task.ardent.task_id && ['completed','partial'].includes(task.state));
        if (recent) {
          setStatus(project.name);
          setLink({href:projectHref(project.id,'/room?lineage='+encodeURIComponent(recent.id)),label:'Investigate '+recent.title});
          return;
        }
      }
      setStatus('No completed agent task in your active projects. Start with the worked example.');
    }
    void find().catch(() => {
      if (!abort.signal.aborted) setStatus('Project history is unavailable with this sign-in. You can still run the example locally.');
    });
    return () => abort.abort();
  }, []);
  return <><p role="status">{status}</p>{link ? <a href={link.href}>{link.label}</a> : <a href="/studio">Open Studio</a>}</>;
}
