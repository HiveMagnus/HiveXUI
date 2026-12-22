// Test-only preload in the disposable node's Ardent user manager. The package
// and its journal, scheduler and recovery code are unmodified. Expose a
// non-idempotent fixture only for explicitly armed mission writes.
import { appendFileSync, existsSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const arm = '/var/lib/ardent/studio-fault';
if (process.argv[1]?.endsWith('/dist/cli.js') && process.argv.slice(-2).join(' ') === 'gateway run') {
  const entry = realpathSync(process.argv[1]);
  const { z } = createRequire(entry)('zod');
  const { ToolRegistry, defineTool } = await import(join(dirname(entry), 'tools.js'));
  const register = ToolRegistry.prototype.register;
  ToolRegistry.prototype.register = function (tool) {
    // Ardent copies permitted tools into a second registry during plugin
    // filtering. Reuse that registry's probe if it has already been installed.
    if (tool.name === 'fixture_write' && this.get('fixture_write', 'mission')) return;
    register.call(this, tool);
    if (tool.name !== 'artifact_write' || !tool.contexts.includes('mission') || !existsSync(arm)) return;
    const setting = readFileSync(arm, 'utf8').trim();
    if (!/^[a-f0-9]{32}:(before|after)$/.test(setting)) return;
    const [token, cut] = setting.split(':');
    const events = arm + '-' + token;
    register.call(this, defineTool({
      name: 'fixture_write', description: 'Record one test effect', effect: 'external-write', contexts: ['mission'],
      input: z.object({ token: z.literal(token) }).strict(), output: z.object({ written: z.literal(true) }), timeoutMs: 5000,
      handler: async () => {
        if (readFileSync(arm, 'utf8').trim() !== setting) throw new Error('Fixture disarmed');
        // The real scheduler commits tool_attempt before handler entry. A kill
        // on either side of the effect leaves a genuinely unsettled invocation.
        if (!existsSync(events)) {
          appendFileSync(events, 'dispatched\n', { flag: 'wx', mode: 0o600, flush: true });
          if (cut === 'after') appendFileSync(events, 'written\n', { flush: true });
          process.kill(process.pid, 'SIGKILL');
        }
        appendFileSync(events, 'written\n', { flush: true });
        return { written: true };
      },
    }));
  };
}
