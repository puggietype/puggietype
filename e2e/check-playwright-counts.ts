// Fails unless a Playwright JSON report shows exactly N passed tests and no
// skipped, failed or flaky ones. Playwright treats skips as success, so a
// suite that silently skips (e.g. a build without the GA4 id) would go green.
// Not a spec; CI runs it with Node's type stripping:
//   node e2e/check-playwright-counts.ts <report.json> <expectedPassed>
import { readFileSync } from "node:fs";

type Status = "expected" | "skipped" | "unexpected" | "flaky";
type Counts = Record<Status, number>;
type ReportSuite = {
  specs?: { tests?: { status?: string }[] }[];
  suites?: ReportSuite[];
};
type Report = {
  suites?: ReportSuite[];
  stats?: Partial<Counts>;
  errors?: unknown[];
};

function isStatus(value: string | undefined): value is Status {
  return (
    value === "expected" ||
    value === "skipped" ||
    value === "unexpected" ||
    value === "flaky"
  );
}

/** Per-test statuses from the suites, so a missing stats block can't pass. */
function countTests(suites: ReportSuite[] | undefined, counts: Counts): void {
  for (const suite of suites ?? []) {
    for (const spec of suite.specs ?? []) {
      for (const result of spec.tests ?? []) {
        if (isStatus(result.status)) counts[result.status] += 1;
        else counts.unexpected += 1;
      }
    }
    countTests(suite.suites, counts);
  }
}

function main(): number {
  const [file, expectedText] = process.argv.slice(2);
  const expected = Number(expectedText);
  if (file === undefined || !Number.isInteger(expected) || expected < 1) {
    console.error(
      "usage: node e2e/check-playwright-counts.ts <report.json> <expectedPassed>",
    );
    return 2;
  }

  let report: Report;
  try {
    report = JSON.parse(readFileSync(file, "utf8")) as Report;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`cannot read Playwright JSON report ${file}: ${message}`);
    return 1;
  }

  const counts: Counts = { expected: 0, skipped: 0, unexpected: 0, flaky: 0 };
  countTests(report.suites, counts);
  const stats = report.stats ?? {};
  const line =
    `passed=${counts.expected} skipped=${counts.skipped} ` +
    `failed=${counts.unexpected} flaky=${counts.flaky}; ` +
    `stats expected=${stats.expected} skipped=${stats.skipped} ` +
    `unexpected=${stats.unexpected} flaky=${stats.flaky}`;

  const problems: string[] = [];
  if (counts.expected !== expected || stats.expected !== expected) {
    problems.push(`want exactly ${expected} passed`);
  }
  if (counts.skipped !== 0 || stats.skipped !== 0) problems.push("skipped");
  if (counts.unexpected !== 0 || stats.unexpected !== 0) {
    problems.push("failed");
  }
  if (counts.flaky !== 0 || stats.flaky !== 0) problems.push("flaky");
  if ((report.errors ?? []).length > 0) problems.push("global errors");

  if (problems.length > 0) {
    console.error(
      `Playwright count check FAILED (${problems.join(", ")}): ${line}`,
    );
    return 1;
  }
  console.log(`Playwright count check ok: ${line}`);
  return 0;
}

process.exit(main());
