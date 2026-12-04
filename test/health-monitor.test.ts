import type { Logging } from 'homebridge';
import { appendFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NormalizedPlatformConfig } from '../src/config/types.js';
import { normalizeConfig } from '../src/config/validation.js';
import { HealthMonitor, type HealthStatus } from '../src/services/health-monitor.js';
import { HistoryStore } from '../src/services/history-store.js';

const dirs: string[] = [];
const monitors: HealthMonitor[] = [];
async function setup(options: {
  missing?: boolean;
  separate?: boolean;
  badHistory?: boolean;
  threshold?: number;
  config?: Partial<NormalizedPlatformConfig>;
} = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'health-monitor-'));
  dirs.push(dir);
  const path = join(dir, 'log');
  const historyPath = join(dir, 'history.json');
  if (!options.missing) {
    await writeFile(path, 'old\n');
  }
  if (options.badHistory) {
    await mkdir(historyPath);
  }
  const log = { info: vi.fn(), warn: vi.fn(), debug: vi.fn(), error: vi.fn() } as unknown as Logging;
  const config = {
    ...normalizeConfig({ platform: 'HealthMonitor' }, dir),
    logFile: path, scanIntervalSeconds: 0.01, reconnectIntervalSeconds: 0.02,
    resetAfterSeconds: 0.15, errorThreshold: options.threshold ?? 1,
    separateWarningSensor: options.separate ?? false, warningThreshold: 2,
    ...options.config,
  };
  const history = new HistoryStore(historyPath, log);
  const monitor = new HealthMonitor(config, log, history);
  monitors.push(monitor);
  const statuses: HealthStatus[] = [];
  monitor.onStatus((status) => statuses.push(status));
  return { dir, path, historyPath, monitor, history, statuses, log, config };
}
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
afterEach(async () => {
  await Promise.all(monitors.splice(0).map((monitor) => monitor.stop()));
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe('HealthMonitor integration', () => {
  it('accepts an ERROR test on demand once the log is readable and keeps its entries out of history', async () => {
    const { monitor, path, history, statuses } = await setup({
      missing: true,
      threshold: 3,
      config: { name: 'Health Monitor Test' },
    });
    monitor.start();
    await vi.waitFor(() => {
      expect(statuses.at(-1)).toMatchObject({ monitoring: 'UNAVAILABLE', active: false });
    });
    expect(monitor.runTest('error')).toBe(false);
    await writeFile(path, '[homebridge-test] [WARN] actual warning\n');
    await vi.waitFor(() => {
      expect(statuses.at(-1)).toMatchObject({ monitoring: 'OPERATIONAL', active: false });
    });
    expect(monitor.runTest('error')).toBe(true);
    expect(statuses.at(-1)).toMatchObject({ active: true, warningActive: false, snapshot: { anomalyCount: 3 } });
    expect(await readFile(path, 'utf8')).toBe('[homebridge-test] [WARN] actual warning\n');
    await vi.waitFor(async () => {
      expect(await history.load()).toEqual([expect.objectContaining({ message: 'actual warning' })]);
    });
    await vi.waitFor(() => {
      expect(statuses.at(-1)?.active).toBe(false);
    });
  });

  it('resets a test alert before a longer log scan interval elapses', async () => {
    const { monitor, statuses } = await setup({ config: { scanIntervalSeconds: 5 } });
    monitor.start();
    await vi.waitFor(() => {
      expect(statuses.at(-1)?.monitoring).toBe('OPERATIONAL');
    });
    expect(monitor.runTest('error')).toBe(true);
    expect(statuses.at(-1)?.active).toBe(true);
    await vi.waitFor(() => {
      expect(statuses.at(-1)?.active).toBe(false);
    });
  });

  it.each([false, true])('routes an on-demand WARN test with separateWarningSensor=%s', async (separate) => {
    const { monitor, statuses } = await setup({
      separate,
      threshold: 3,
      config: { monitorWarnings: !separate },
    });
    monitor.start();
    await vi.waitFor(() => {
      expect(statuses.at(-1)?.monitoring).toBe('OPERATIONAL');
    });
    expect(monitor.runTest('warning')).toBe(true);
    const testAlert = statuses.at(-1);
    expect(testAlert).toMatchObject({ active: !separate, warningActive: separate });
    expect(testAlert?.snapshot.anomalies.map((anomaly) => anomaly.severity)).toEqual(
      Array.from({ length: separate ? 2 : 3 }, () => 'warning'),
    );
  });

  it('keeps the main sensor active during a WARN test until a log scan confirms its reset', async () => {
    const { monitor, path, statuses } = await setup({ separate: true });
    monitor.start();
    await vi.waitFor(() => {
      expect(statuses.at(-1)?.monitoring).toBe('OPERATIONAL');
    });
    await appendFile(path, '[homebridge-test] [ERROR] real error\n');
    await vi.waitFor(() => {
      expect(statuses.at(-1)?.active).toBe(true);
    });
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 1000);
    try {
      expect(monitor.runTest('warning')).toBe(true);
      expect(statuses.at(-1)).toMatchObject({ active: true, warningActive: true });
    } finally {
      clock.mockRestore();
    }
    await vi.waitFor(() => {
      expect(statuses.at(-1)?.active).toBe(false);
    });
  });

  it('rejects a WARN test and explains why when both warning options are off', async () => {
    const { monitor, statuses, log } = await setup();
    monitor.start();
    await vi.waitFor(() => {
      expect(statuses.at(-1)?.monitoring).toBe('OPERATIONAL');
    });
    expect(monitor.runTest('warning')).toBe(false);
    expect(log.info).toHaveBeenCalledWith(expect.stringContaining('skipped Test WARN'));
    expect(statuses.at(-1)).toMatchObject({ active: false, warningActive: false, snapshot: { anomalies: [] } });
  });

  it('continues publishing status when a sensor update throws', async () => {
    const { monitor, log, path } = await setup();
    monitor.onStatus(() => {
      throw new Error('accessory unavailable');
    });
    const otherSensor = vi.fn();
    monitor.onStatus(otherSensor);
    monitor.start();
    await vi.waitFor(() => {
      expect(otherSensor).toHaveBeenLastCalledWith(expect.objectContaining({ monitoring: 'OPERATIONAL' }));
    });
    await appendFile(path, '[homebridge-test] [ERROR] failed\n');
    await vi.waitFor(() => {
      expect(otherSensor).toHaveBeenLastCalledWith(expect.objectContaining({ active: true }));
    });
    expect(log.error).toHaveBeenCalledWith('Health Monitor could not publish sensor status: %s', 'Error: accessory unavailable');
  });

  it('retries a missing file, rate limits warnings and reads lines when it appears', async () => {
    const { monitor, path, statuses, log } = await setup({ missing: true });
    monitor.start();
    await vi.waitFor(() => { expect(statuses.at(-1)?.monitoring).toBe('UNAVAILABLE'); });
    await wait(100);
    expect(log.warn).toHaveBeenCalledTimes(1);
    await writeFile(path, '[homebridge-test] [ERROR] appeared\n');
    await vi.waitFor(() => { expect(statuses.at(-1)).toMatchObject({ monitoring: 'OPERATIONAL', active: true }); });
    expect(statuses.some((status) => status.monitoring === 'RECONNECTING')).toBe(true);
  });

  it('detects errors, resets once, and does not reactivate using pre-reset evidence', async () => {
    const { monitor, path, statuses } = await setup({ threshold: 2 });
    const failure = '[homebridge-test] [ERROR] failed to connect\n';
    monitor.start();
    await vi.waitFor(() => { expect(statuses.at(-1)?.monitoring).toBe('OPERATIONAL'); });
    await appendFile(path, failure.repeat(2));
    await vi.waitFor(() => { expect(statuses.at(-1)?.active).toBe(true); });
    await vi.waitFor(() => { expect(statuses.at(-1)?.active).toBe(false); });
    await appendFile(path, failure);
    await vi.waitFor(() => {
      expect(statuses.at(-1)).toMatchObject({ active: false, snapshot: { anomalyCount: 1 } });
    });
  });

  it('keeps the existing alert during an outage and reports unknown diagnostics', async () => {
    const { monitor, path, statuses } = await setup();
    monitor.start();
    await vi.waitFor(() => { expect(statuses.at(-1)?.monitoring).toBe('OPERATIONAL'); });
    await appendFile(path, '[homebridge-test] [ERROR] failed\n');
    await vi.waitFor(() => { expect(statuses.at(-1)?.active).toBe(true); });
    await rename(path, `${path}.old`);
    await wait(220);
    await vi.waitFor(() => {
      const status = statuses.at(-1);
      expect(status).toMatchObject({ active: true, monitoring: 'UNAVAILABLE' });
      expect(status?.snapshot.plugins[0]?.severity).toBe('UNKNOWN');
    }, { interval: 10 });
    await rename(`${path}.old`, path);
    await vi.waitFor(() => { expect(statuses.at(-1)).toMatchObject({ active: false, monitoring: 'OPERATIONAL' }); });
  });

  it('keeps monitoring and retries history writes after a storage failure', async () => {
    const { monitor, path, historyPath, statuses, log } = await setup({ badHistory: true });
    monitor.start();
    await vi.waitFor(() => { expect(statuses.at(-1)?.monitoring).toBe('OPERATIONAL'); });
    await appendFile(path, '[homebridge-test] [ERROR] failed to connect\n'.repeat(2));
    await vi.waitFor(() => { expect(statuses.at(-1)?.active).toBe(true); });
    expect(statuses.at(-1)?.snapshot.anomalyCount).toBe(2);
    await vi.waitFor(() => { expect(log.warn).toHaveBeenCalledWith('Health Monitor cannot save anomaly history; log monitoring continues.'); });
    await rm(historyPath, { recursive: true });
    await appendFile(path, '[homebridge-test] [ERROR] third\n');
    await vi.waitFor(() => { expect(log.info).toHaveBeenCalledWith('Health Monitor history storage restored.'); });
    await vi.waitFor(async () => {
      expect(await readFile(historyPath, 'utf8')).toContain('third');
    });
  });

  it('separates warning thresholds from error thresholds', async () => {
    const { monitor, path, statuses } = await setup({ separate: true, config: { resetAfterSeconds: 0.3 } });
    monitor.start();
    await vi.waitFor(() => { expect(statuses.at(-1)?.monitoring).toBe('OPERATIONAL'); });
    await appendFile(path, '[homebridge-test] [WARN] retrying\n');
    await vi.waitFor(() => {
      const status = statuses.at(-1);
      expect(status?.snapshot.anomalies).toHaveLength(1);
      expect(status).toMatchObject({ active: false, warningActive: false });
    });
    await appendFile(path, '[homebridge-test] [WARNING] retrying\n');
    await vi.waitFor(() => { expect(statuses.at(-1)).toMatchObject({ active: false, warningActive: true }); });
    await appendFile(path, '[homebridge-test] [ERROR] failed\n');
    await vi.waitFor(() => { expect(statuses.at(-1)).toMatchObject({ active: true, warningActive: true }); });
    await vi.waitFor(() => { expect(statuses.at(-1)).toMatchObject({ active: false, warningActive: false }); });
  });

  it('alerts on the fifth plain mDNS warning for the same interface', async () => {
    const { monitor, path, statuses } = await setup({
      separate: true,
      threshold: 3,
      config: { monitorWarnings: true, warningThreshold: 5, resetAfterSeconds: 10 },
    });
    const warning = "Encountered MDNS socket error on socket 'tun0' : Error: send ENODEV 224.0.0.251:5353\n"
      + '    at doSend (node:dgram:880:16)\n';
    monitor.start();
    await vi.waitFor(() => { expect(statuses.at(-1)?.monitoring).toBe('OPERATIONAL'); });

    await appendFile(path, warning.repeat(4) + warning.replace('tun0', 'eth0'));
    await vi.waitFor(() => {
      const status = statuses.at(-1);
      expect(status?.snapshot.anomalies).toHaveLength(5);
      expect(status).toMatchObject({ active: false, warningActive: false });
    });

    await appendFile(path, warning);
    await vi.waitFor(() => {
      expect(statuses.at(-1)).toMatchObject({ active: false, warningActive: true });
    });
  });

  it('waits for a pending write on shutdown and never starts a concurrent poll', async () => {
    const { monitor, history, path, statuses } = await setup();
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const original = history.addMany.bind(history);
    const add = vi.spyOn(history, 'addMany').mockImplementation(async (item) => { await gate; await original(item); });
    monitor.start();
    await vi.waitFor(() => { expect(statuses.at(-1)?.monitoring).toBe('OPERATIONAL'); });
    await appendFile(path, '[homebridge-test] [ERROR] first\n');
    await vi.waitFor(() => { expect(add).toHaveBeenCalledTimes(1); });
    await appendFile(path, '[homebridge-test] [ERROR] later\n');
    await wait(60);
    expect(add).toHaveBeenCalledTimes(1);
    const stopped = monitor.stop();
    release?.();
    await stopped;
    expect(statuses.at(-1)?.monitoring).toBe('DISABLED');
    await wait(40);
    expect(add).toHaveBeenCalledTimes(1);
  });

  it('cancels startup during history loading and can restart cleanly at EOF', async () => {
    const { monitor, history, path, statuses, log } = await setup();
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const original = history.load.bind(history);
    const load = vi.spyOn(history, 'load').mockImplementationOnce(async () => { await gate; return original(); });
    monitor.start();
    await vi.waitFor(() => { expect(load).toHaveBeenCalledOnce(); });
    const stopped = monitor.stop();
    release?.();
    await stopped;
    expect(log.info).not.toHaveBeenCalled();
    await appendFile(path, '[homebridge-test] [ERROR] old\n');
    monitor.start();
    await vi.waitFor(() => { expect(statuses.at(-1)?.monitoring).toBe('OPERATIONAL'); });
    expect(statuses.at(-1)?.active).toBe(false);
    expect(statuses.at(-1)?.snapshot.anomalyCount).toBe(0);
    await appendFile(path, '[homebridge-test] [ERROR] new\n');
    await vi.waitFor(() => { expect(statuses.at(-1)?.active).toBe(true); });
  });
});
