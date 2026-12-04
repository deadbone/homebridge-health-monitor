import { createHash } from 'node:crypto';
import { getSystemErrorMap, stripVTControlCharacters } from 'node:util';
import type { NormalizedPlatformConfig } from '../config/types.js';

export type AnomalySeverity = 'error' | 'warning';
export type PluginSeverity = 'HEALTHY' | 'WARNING' | 'CRITICAL' | 'UNKNOWN';

export interface LogAnomaly {
  readonly timestamp: number;
  readonly severity: AnomalySeverity;
  readonly pluginName: string | undefined;
  readonly message: string;
  readonly line: string;
  readonly groupKey?: string;
  readonly occurrences?: number;
  readonly firstOccurrence?: number;
  readonly lastOccurrence?: number;
}

export interface PluginDiagnostic {
  readonly pluginName: string;
  readonly errorCount: number;
  readonly warningCount: number;
  readonly lastError: string | undefined;
  readonly lastOccurrence: number | undefined;
  readonly repeatedErrorCount: number;
  readonly severity: PluginSeverity;
}

export interface HealthSnapshot {
  readonly anomalyCount: number;
  readonly alertActive: boolean;
  readonly warningAlertActive: boolean;
  readonly anomalies: readonly LogAnomaly[];
  readonly lastAnomaly: LogAnomaly | undefined;
  readonly plugins: readonly PluginDiagnostic[];
}

const LEVEL = /^(ERROR|WARN|WARNING|INFO|DEBUG|TRACE|SUCCESS)$/i;
const SELF = /^(homebridge-health-monitor|healthmonitor|homebridge health monitor)$/i;
const CIAO_SOCKET_WARNING = /^Encountered MDNS socket error on socket '[^']+' : \S/;
const NODE_EXCEPTION = /^(?:AggregateError|AssertionError|EvalError|RangeError|ReferenceError|SyntaxError|TypeError|URIError|Error(?= \[))(?: \[[A-Z0-9_]+])?:(?:\s|$)/;
const EMBEDDED_SYSTEM_ERROR = /(?::|\s-)\s+Error:\s+(?:[a-z][a-zA-Z0-9_]*\s+)?(E[A-Z0-9_]+)(?=\s|$)/;
const SYSTEM_ERROR_CODES = new Set(Array.from(getSystemErrorMap().values(), ([code]) => code));
const MAX_EVENTS = 10000;
const MAX_PLUGINS = 256;

export class LogAnalyzer {
  private anomalies: LogAnomaly[] = [];
  private readonly plugins = new Map<string, { lastError: string | undefined; lastOccurrence: number | undefined }>();

  public constructor(private readonly config: NormalizedPlatformConfig) {}

  public ingest(line: string, now = Date.now()): LogAnomaly | undefined {
    const parsed = parseLine(line);
    if (!parsed || SELF.test(parsed.pluginName) || parsed.pluginName.toLowerCase() === this.config.name.toLowerCase()) {
      return undefined;
    }
    if (this.plugins.size < MAX_PLUGINS || this.plugins.has(parsed.pluginName)) {
      if (!this.plugins.has(parsed.pluginName)) {
        this.plugins.set(parsed.pluginName, { lastError: undefined, lastOccurrence: undefined });
      }
    } else {
      parsed.pluginName = 'unknown';
      if (!this.plugins.has('unknown')) {
        this.plugins.set('unknown', { lastError: undefined, lastOccurrence: undefined });
      }
    }
    this.prune(now);
    const timestamp = Math.min(now, parsed.loggedAt ?? now);
    if (!parsed.severity || timestamp < this.retentionCutoff(now)) {
      return undefined;
    }
    // Hash the unredacted message: different credentials/IDs must not silently merge.
    const groupKey = createHash('sha256').update(JSON.stringify([
      parsed.signatureSource, parsed.severity, parsed.message.trim(),
    ])).digest('hex');
    const repeatCutoff = now - this.config.repeatWindowSeconds * 1000;
    const related = this.config.groupRepeatedErrors && timestamp >= repeatCutoff
      ? this.anomalies.filter((item) => item.groupKey === groupKey && item.timestamp >= repeatCutoff)
      : [];
    const anomaly: LogAnomaly = {
      timestamp,
      severity: parsed.severity,
      pluginName: parsed.pluginName,
      message: sanitizeMessage(parsed.message),
      line: '', // Raw log lines are deliberately not retained.
      groupKey,
      occurrences: related.length + 1,
      firstOccurrence: related.reduce((first, item) => Math.min(first, item.timestamp), timestamp),
      lastOccurrence: related.reduce((last, item) => Math.max(last, item.timestamp), timestamp),
    };
    const previous = this.plugins.get(parsed.pluginName);
    this.plugins.set(parsed.pluginName, {
      lastError: anomaly.severity === 'error' ? anomaly.message : previous?.lastError,
      lastOccurrence: Math.max(previous?.lastOccurrence ?? timestamp, timestamp),
    });
    this.anomalies.push(anomaly);
    this.prune(now);
    return anomaly;
  }

  public reset(severity?: AnomalySeverity): void {
    this.anomalies = severity ? this.anomalies.filter((item) => item.severity !== severity) : [];
  }

  public snapshot(now = Date.now(), operational = true): HealthSnapshot {
    this.prune(now);
    const recent = this.anomalies.filter((item) => item.timestamp >= now - this.config.analysisWindowSeconds * 1000);
    const includeWarnings = this.config.monitorWarnings && !this.config.separateWarningSensor;
    const counted = recent.filter((item) => item.severity === 'error' || includeWarnings);
    const repetitions = this.config.groupRepeatedErrors ? this.countRepetitions(now) : undefined;
    const mainCount = repetitions ? Math.max(repetitions.errorCount, includeWarnings ? repetitions.warningCount : 0) : counted.length;
    const warningCount = repetitions?.warningCount ?? recent.filter((item) => item.severity === 'warning').length;
    const plugins = [...this.plugins.keys()].map((pluginName): PluginDiagnostic => {
      const events = recent.filter((item) => item.pluginName === pluginName);
      const errors = events.filter((item) => item.severity === 'error');
      const repeatedErrorCount = repetitions?.pluginErrors.get(pluginName) ?? 0;
      const criticalErrorCount = repetitions ? repeatedErrorCount : errors.length;
      return {
        pluginName,
        errorCount: errors.length,
        warningCount: events.length - errors.length,
        lastError: this.plugins.get(pluginName)?.lastError,
        lastOccurrence: this.plugins.get(pluginName)?.lastOccurrence,
        repeatedErrorCount: repeatedErrorCount > 1 ? repeatedErrorCount : 0,
        severity: !operational || pluginName === 'unknown' ? 'UNKNOWN'
          : criticalErrorCount >= this.config.pluginErrorThreshold ? 'CRITICAL'
            : events.length > 0 ? 'WARNING' : 'HEALTHY',
      };
    });
    return {
      anomalyCount: counted.length,
      alertActive: mainCount >= this.config.errorThreshold || plugins.some((plugin) => plugin.severity === 'CRITICAL'),
      warningAlertActive: this.config.separateWarningSensor && warningCount >= this.config.warningThreshold,
      anomalies: [...recent],
      lastAnomaly: counted.at(-1),
      plugins,
    };
  }

  private countRepetitions(now: number): { errorCount: number; warningCount: number; pluginErrors: Map<string, number> } {
    const cutoff = now - this.config.repeatWindowSeconds * 1000;
    const groups = new Map<string, number>();
    const pluginErrors = new Map<string, number>();
    let errorCount = 0;
    let warningCount = 0;

    for (const item of this.anomalies) {
      if (!item.groupKey || item.timestamp < cutoff) {
        continue;
      }
      const count = (groups.get(item.groupKey) ?? 0) + 1;
      groups.set(item.groupKey, count);
      if (item.severity === 'warning') {
        warningCount = Math.max(warningCount, count);
      } else {
        errorCount = Math.max(errorCount, count);
        if (item.pluginName && item.pluginName !== 'unknown') {
          pluginErrors.set(item.pluginName, Math.max(pluginErrors.get(item.pluginName) ?? 0, count));
        }
      }
    }
    return { errorCount, warningCount, pluginErrors };
  }

  private retentionCutoff(now: number): number {
    const { analysisWindowSeconds, groupRepeatedErrors, repeatWindowSeconds } = this.config;
    const retentionSeconds = groupRepeatedErrors ? Math.max(analysisWindowSeconds, repeatWindowSeconds) : analysisWindowSeconds;
    return now - retentionSeconds * 1000;
  }

  private prune(now: number): void {
    const cutoff = this.retentionCutoff(now);
    this.anomalies = this.anomalies.filter((item) => item.timestamp >= cutoff).slice(-MAX_EVENTS);
  }
}

function parseLine(raw: string): {
  pluginName: string;
  signatureSource: string | string[];
  severity: AnomalySeverity | undefined;
  message: string;
  loggedAt: number | undefined;
} | undefined {
  let rest = stripVTControlCharacters(raw).trim();
  if (!rest) {
    return undefined;
  }
  const tokens: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = /^\[([^\]]+)]\s*/.exec(rest))) {
    tokens.push(match[1] ?? '');
    rest = rest.slice(match[0].length);
    // Only timestamp, source and level prefixes are metadata.
    if (tokens.length >= 3) {
      break;
    }
  }
  const explicit = tokens.find((token) => LEVEL.test(token));
  const bare = /^(ERROR|WARN|WARNING|INFO|DEBUG|TRACE|SUCCESS)(?::|\s+-)\s*/i.exec(rest);
  if (bare) {
    rest = rest.slice(bare[0].length);
  }
  const candidates = tokens.filter((token) => !LEVEL.test(token) && !/^\d/.test(token) && !/^homebridge$/i.test(token));
  const source = candidates.length === 1 ? candidates[0] : undefined;
  // Ciao logs this warning directly to the console, outside Homebridge's logger.
  const ciaoWarning = CIAO_SOCKET_WARNING.test(rest);
  const pluginName = source && /^[\w@ .:/-]{1,100}$/.test(source) ? source
    : candidates.length === 0 && ciaoWarning ? 'ciao' : 'unknown';
  const signatureSource = candidates.length > 1 ? candidates : source ?? pluginName;
  const level = (explicit ?? bare?.[1])?.toUpperCase() ?? (ciaoWarning ? 'WARN' : recognizeNodeError(rest) ?? readAnsiLevel(raw, rest));
  const severity = level === 'ERROR' ? 'error' : level === 'WARN' || level === 'WARNING' ? 'warning' : undefined;
  return { pluginName, signatureSource, severity, message: rest, loggedAt: severity ? parseLogTimestamp(tokens[0]) : undefined };
}

function recognizeNodeError(message: string): 'ERROR' | undefined {
  const systemCode = EMBEDDED_SYSTEM_ERROR.exec(message)?.[1];
  if (NODE_EXCEPTION.test(message) || (systemCode && SYSTEM_ERROR_CODES.has(systemCode))) {
    return 'ERROR';
  }
  return undefined;
}

function readAnsiLevel(raw: string, message: string): 'ERROR' | 'WARN' | undefined {
  // Homebridge wraps the message (not timestamp/source) in ANSI red/yellow.
  const escape = String.fromCharCode(27);
  const nativeLevel = ['31', '33'].find((color) => {
    const prefix = `${escape}[${color}m`;
    const start = raw.indexOf(prefix);
    if (start < 0) {
      return false;
    }
    const colored = raw.slice(start + prefix.length);
    return (colored.endsWith(`${escape}[39m`) || colored.endsWith(`${escape}[0m`))
      && stripVTControlCharacters(colored).trim() === message;
  });
  return nativeLevel === '31' ? 'ERROR' : nativeLevel === '33' ? 'WARN' : undefined;
}

function parseLogTimestamp(value: string | undefined): number | undefined {
  if (!value) {
    return undefined;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp) ? timestamp : undefined;
  }
  // Homebridge uses toLocaleString() for its native timestamps.
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4}),?\s+(\d{1,2}):(\d{2}):(\d{2})(?:\s+(AM|PM))?$/i.exec(value);
  if (!match) {
    return undefined;
  }
  const [, first, second, yearText, hourText, minuteText, secondText, dayPeriod] = match;
  // Recognize the native US (12-hour) and French (24-hour) forms.
  const month = Number(dayPeriod ? first : second);
  const day = Number(dayPeriod ? second : first);
  const year = Number(yearText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const seconds = Number(secondText);
  if (dayPeriod && (hour < 1 || hour > 12)) {
    return undefined;
  }
  const hours = dayPeriod ? hour % 12 + (dayPeriod.toUpperCase() === 'PM' ? 12 : 0) : hour;
  const date = new Date(year, month - 1, day, hours, minute, seconds);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day
    || date.getHours() !== hours || date.getMinutes() !== minute || date.getSeconds() !== seconds) {
    return undefined;
  }
  return date.getTime();
}

export function sanitizeMessage(message: string): string {
  return stripVTControlCharacters(message)
    .replace(/\b(?:https?|rtsp|mqtts?):\/\/[^\s]+/gi, '[url]')
    .replace(/\b(?:bearer|basic)\s+[^\s,;]+/gi, '[authorization]')
    .replace(/(["']?(?:password|passwd|token|secret|api[_-]?key|authorization|cookie)["']?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi, '$1[redacted]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email]')
    .slice(0, 500);
}
