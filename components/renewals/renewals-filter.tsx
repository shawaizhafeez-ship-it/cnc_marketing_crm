"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  EXPIRY_PERIOD_MODE_LABELS,
  isExpiryPeriodMode,
} from "@/lib/renewals/prepare-email-data";
import type { ExpiryPeriodMode } from "@/lib/renewals/types";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

type RenewalsFilterProps = {
  mode: ExpiryPeriodMode;
  month: number;
  year: number;
  availableMonths: number[];
  availableYears: number[];
};

const PERIOD_MODES: ExpiryPeriodMode[] = ["month", "year", "up_to_year"];

export function RenewalsFilter({
  mode,
  month,
  year,
  availableMonths,
  availableYears,
}: RenewalsFilterProps) {
  const router = useRouter();
  const [selectedMode, setSelectedMode] = useState<ExpiryPeriodMode>(mode);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const rawMode = String(formData.get("mode") ?? "month");
    const nextMode: ExpiryPeriodMode = isExpiryPeriodMode(rawMode)
      ? rawMode
      : "month";
    const selectedYear = String(formData.get("year") ?? "");
    const selectedMonth = String(formData.get("month") ?? "");

    const params = new URLSearchParams({ mode: nextMode, year: selectedYear });
    if (nextMode === "month") {
      params.set("month", selectedMonth);
    }

    router.push(`/renewals?${params.toString()}`);
  }

  const months =
    availableMonths.length > 0 ? availableMonths : Array.from({ length: 12 }, (_, i) => i + 1);
  const years =
    availableYears.length > 0
      ? availableYears
      : [new Date().getFullYear(), new Date().getFullYear() + 1];

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Calendar className="h-5 w-5" />
          Expiry period
        </CardTitle>
        <CardDescription>
          Filter active certificates (ops_status ≠ done) by a specific month, a
          whole expiry year, or everything expired up to a chosen year.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-4">
          <div className="space-y-2">
            <Label htmlFor="mode">Filter by</Label>
            <select
              id="mode"
              name="mode"
              value={selectedMode}
              onChange={(e) => {
                const value = e.target.value;
                if (isExpiryPeriodMode(value)) setSelectedMode(value);
              }}
              className="flex h-9 w-52 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
            >
              {PERIOD_MODES.map((value) => (
                <option key={value} value={value}>
                  {EXPIRY_PERIOD_MODE_LABELS[value]}
                </option>
              ))}
            </select>
          </div>

          {selectedMode === "month" && (
            <div className="space-y-2">
              <Label htmlFor="month">Month</Label>
              <select
                id="month"
                name="month"
                defaultValue={month}
                className="flex h-9 w-44 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
              >
                {months.map((m) => (
                  <option key={m} value={m}>
                    {MONTH_NAMES[m - 1]}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="year">Year</Label>
            <select
              id="year"
              name="year"
              defaultValue={year}
              className="flex h-9 w-28 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <Button type="submit">Filter certificates</Button>
        </form>
      </CardContent>
    </Card>
  );
}
