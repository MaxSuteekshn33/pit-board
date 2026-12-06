"use client";

import { CopyButton, DownloadButton } from "@/components/copy-button";
import { reportCsv, reportText, type MonthlyReport } from "@/lib/report";

export function ReportTools({ report, slug }: { report: MonthlyReport; slug: string }) {
  return (
    <div className="no-print flex flex-wrap gap-2">
      <DownloadButton content={reportCsv(report)} filename={`pit-board-report-${slug}.csv`} label="Download CSV" />
      <CopyButton text={reportText(report)} label="Copy as text" />
    </div>
  );
}
