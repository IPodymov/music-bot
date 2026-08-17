type MetricLabelValue = string | number | boolean;
export type MetricLabels = Readonly<Record<string, MetricLabelValue>>;
type MetricKind = "counter" | "gauge" | "summary";

const defaultMetrics: ReadonlyArray<readonly [string, MetricKind]> = [
  ["audio_delivery_failed_total", "counter"],
  ["audio_delivery_total", "counter"],
  ["bot_updates_total", "counter"],
  ["provider_errors_total", "counter"],
  ["provider_latency_ms", "summary"],
  ["provider_requests_total", "counter"],
  ["queue_depth", "gauge"],
  ["queue_job_duration", "summary"],
  ["track_match_confidence", "summary"],
  ["track_resolution_failed_total", "counter"],
  ["track_resolution_total", "counter"],
];

type MetricSample = {
  name: string;
  labels: MetricLabels;
  value: number;
};

type Observation = {
  name: string;
  labels: MetricLabels;
  count: number;
  sum: number;
};

export class MetricsRegistry {
  private readonly metricKinds = new Map<string, MetricKind>(defaultMetrics);
  private readonly samples = new Map<string, MetricSample>();
  private readonly observations = new Map<string, Observation>();

  public increment(name: string, labels: MetricLabels = {}, amount = 1): void {
    this.register(name, "counter");
    const key = metricKey(name, labels);
    const current = this.samples.get(key);
    this.samples.set(key, {
      name,
      labels,
      value: (current?.value ?? 0) + amount,
    });
  }

  public set(name: string, value: number, labels: MetricLabels = {}): void {
    this.register(name, "gauge");
    this.samples.set(metricKey(name, labels), { name, labels, value });
  }

  public observe(name: string, value: number, labels: MetricLabels = {}): void {
    this.register(name, "summary");
    const key = metricKey(name, labels);
    const current = this.observations.get(key);
    this.observations.set(key, {
      name,
      labels,
      count: (current?.count ?? 0) + 1,
      sum: (current?.sum ?? 0) + value,
    });
  }

  public render(): string {
    const lines: string[] = [];
    const populatedNames = new Set([
      ...[...this.samples.values()].map(({ name }) => name),
      ...[...this.observations.values()].map(({ name }) => name),
    ]);
    for (const [name, kind] of [...this.metricKinds].sort(([left], [right]) =>
      left.localeCompare(right),
    )) {
      lines.push(`# TYPE ${name} ${kind}`);
      if (!populatedNames.has(name)) {
        if (kind === "summary") {
          lines.push(`${name}_count 0`);
          lines.push(`${name}_sum 0`);
        } else {
          lines.push(`${name} 0`);
        }
      }
    }
    for (const sample of [...this.samples.values()].sort(compareMetrics)) {
      lines.push(
        `${sample.name}${renderLabels(sample.labels)} ${sample.value}`,
      );
    }
    for (const observation of [...this.observations.values()].sort(
      compareMetrics,
    )) {
      const labels = renderLabels(observation.labels);
      lines.push(`${observation.name}_count${labels} ${observation.count}`);
      lines.push(`${observation.name}_sum${labels} ${observation.sum}`);
    }
    return `${lines.join("\n")}\n`;
  }

  private register(name: string, kind: MetricKind): void {
    const registeredKind = this.metricKinds.get(name);
    if (registeredKind && registeredKind !== kind) {
      throw new Error(
        `Metric ${name} is already registered as ${registeredKind}`,
      );
    }
    this.metricKinds.set(name, kind);
  }
}

function metricKey(name: string, labels: MetricLabels): string {
  return `${name}:${Object.entries(labels)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${String(value)}`)
    .join(",")}`;
}

function renderLabels(labels: MetricLabels): string {
  const entries = Object.entries(labels).sort(([left], [right]) =>
    left.localeCompare(right),
  );
  if (entries.length === 0) {
    return "";
  }
  const rendered = entries
    .map(([key, value]) => `${key}="${escapeLabel(String(value))}"`)
    .join(",");
  return `{${rendered}}`;
}

function escapeLabel(value: string): string {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll("\n", "\\n")
    .replaceAll('"', '\\"');
}

function compareMetrics(
  left: { name: string },
  right: { name: string },
): number {
  return left.name.localeCompare(right.name);
}
