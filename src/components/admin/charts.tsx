"use client";

import { Bar, BarChart, CartesianGrid, Legend, Line, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatRupiah, formatRupiahShort } from "@/lib/money";
import { monthLabel } from "@/modules/finance/service";

// Grafik ringan untuk keuangan & analitik. Warna dari token CSS supaya ikut tema terang/gelap.

const AXIS = { fontSize: 12, fill: "var(--muted-foreground)" };
const GRID = "var(--border)";

const shortRupiah = (v: number) => formatRupiahShort(Math.round(v)).replace(/^(-?)Rp/, "$1");

function Frame({ label, children, height = 260 }: { label: string; children: React.ReactElement; height?: number }) {
  return (
    <div role="img" aria-label={label} style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}

const tooltipStyle = {
  contentStyle: { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 6, fontSize: 12, color: "var(--popover-foreground)" },
  labelStyle: { color: "var(--muted-foreground)" },
  cursor: { fill: "var(--muted)", opacity: 0.5 },
};

export type MonthlyRow = { month: string; revenue: number; grossProfit: number; netProfit: number };

/** Omzet (batang) + laba bersih (garis) per bulan. */
export function RevenueChart({ data }: { data: MonthlyRow[] }) {
  const rows = data.map((d) => ({ ...d, label: monthLabel(d.month) }));
  return (
    <Frame label="Grafik omzet dan laba per bulan">
      <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={shortRupiah} width={52} />
        <Tooltip {...tooltipStyle} formatter={(v) => formatRupiah(Number(v))} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar isAnimationActive={false} dataKey="revenue" name="Omzet" fill="var(--chart-1)" radius={[3, 3, 0, 0]} maxBarSize={36} />
        <Bar isAnimationActive={false} dataKey="grossProfit" name="Laba kotor" fill="var(--chart-2)" radius={[3, 3, 0, 0]} maxBarSize={36} />
        <Line isAnimationActive={false} dataKey="netProfit" name="Laba bersih" stroke="var(--chart-4)" strokeWidth={2} dot={{ r: 2 }} type="monotone" />
      </ComposedChart>
    </Frame>
  );
}

/** Unit masuk per bulan, ditumpuk booking vs walk-in. */
export function UnitsChart({ data }: { data: Array<{ month: string; booking: number; walkin: number }> }) {
  const rows = data.map((d) => ({ ...d, label: monthLabel(d.month) }));
  return (
    <Frame label="Grafik unit masuk per bulan, booking dan walk-in">
      <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} width={32} />
        <Tooltip {...tooltipStyle} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar isAnimationActive={false} dataKey="booking" name="Booking" stackId="u" fill="var(--chart-1)" maxBarSize={36} />
        <Bar isAnimationActive={false} dataKey="walkin" name="Walk-in" stackId="u" fill="var(--chart-3)" radius={[3, 3, 0, 0]} maxBarSize={36} />
      </BarChart>
    </Frame>
  );
}
