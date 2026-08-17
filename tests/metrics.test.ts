import { describe, expect, it } from "vitest";
import { MetricsRegistry } from "../src/infrastructure/observability/metrics.js";

describe("MetricsRegistry", () => {
  it("exposes the application metrics before the first request", () => {
    const output = new MetricsRegistry().render();

    expect(output).toContain("# TYPE track_resolution_total counter");
    expect(output).toContain("track_resolution_total 0");
    expect(output).toContain("provider_latency_ms_count 0");
    expect(output).toContain("queue_job_duration_sum 0");
  });

  it("renders bounded counters, gauges, and observations", () => {
    const metrics = new MetricsRegistry();
    metrics.increment("bot_updates_total", { status: "resolved" });
    metrics.increment("bot_updates_total", { status: "resolved" });
    metrics.set("queue_depth", 3, { queue: "analytics-aggregation" });
    metrics.observe("provider_latency_ms", 12.5, { provider: "spotify" });

    expect(metrics.render()).toContain('bot_updates_total{status="resolved"} 2');
    expect(metrics.render()).toContain('queue_depth{queue="analytics-aggregation"} 3');
    expect(metrics.render()).toContain('provider_latency_ms_count{provider="spotify"} 1');
    expect(metrics.render()).toContain('provider_latency_ms_sum{provider="spotify"} 12.5');
  });
});
