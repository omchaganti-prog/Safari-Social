"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/States";
import { cn } from "@/lib/cn";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Today's date is only known in the browser (the viewer's own time zone), so
// it is read on the client. The server renders a skeleton instead.
const noopSubscribe = () => () => {};
function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/**
 * Month view with real dates and no events. Scheduling is not built yet, so
 * every day is empty; the grid shows where scheduled posts will appear.
 */
export function CalendarMonth() {
  const today = useSyncExternalStore(noopSubscribe, todayKey, () => null);
  const [offset, setOffset] = useState(0);

  if (!today) {
    return (
      <Card>
        <CardBody>
          <Skeleton className="h-96 w-full" />
        </CardBody>
      </Card>
    );
  }

  const [ty, tm, td] = today.split("-").map(Number);
  const view = new Date(ty, tm + offset, 1);
  const year = view.getFullYear();
  const month = view.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leading = view.getDay();
  const cells: Array<number | null> = [
    ...Array.from({ length: leading }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const monthLabel = view.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const isToday = (day: number) => year === ty && month === tm && day === td;

  return (
    <Card>
      <CardHeader
        title={<span aria-live="polite">{monthLabel}</span>}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setOffset(0)} disabled={offset === 0}>
              Today
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Previous month"
              onClick={() => setOffset((o) => o - 1)}
            >
              <ChevronLeft aria-hidden className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Next month"
              onClick={() => setOffset((o) => o + 1)}
            >
              <ChevronRight aria-hidden className="size-4" />
            </Button>
          </>
        }
      />
      <CardBody className="p-0">
        <table className="w-full table-fixed border-collapse text-sm">
          <caption className="sr-only">
            {monthLabel}. No posts scheduled.
          </caption>
          <thead>
            <tr>
              {WEEKDAYS.map((d) => (
                <th
                  key={d}
                  scope="col"
                  className="border-b border-line bg-cream-200 py-2 text-xs font-bold tracking-wide text-ink-muted uppercase"
                >
                  <span className="sm:hidden">{d[0]}</span>
                  <span className="hidden sm:inline">{d}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: cells.length / 7 }, (_, row) => (
              <tr key={row}>
                {cells.slice(row * 7, row * 7 + 7).map((day, col) => (
                  <td
                    key={col}
                    className={cn(
                      "h-14 border-b border-line align-top sm:h-24 [&:not(:last-child)]:border-r",
                      day === null && "bg-cream-100",
                    )}
                  >
                    {day !== null && (
                      <span
                        className={cn(
                          "m-1.5 inline-flex size-7 items-center justify-center rounded-full text-sm tabular",
                          isToday(day)
                            ? "bg-orange-500 font-extrabold text-plum-500"
                            : "text-ink-muted",
                        )}
                      >
                        {day}
                        {isToday(day) && <span className="sr-only"> (today)</span>}
                      </span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </CardBody>
    </Card>
  );
}
