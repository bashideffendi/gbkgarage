import type { Metadata } from "next";
import { ScrollTextIcon } from "lucide-react";
import { Forbidden } from "@/components/admin/forbidden";
import { PageHeader } from "@/components/admin/page-header";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateShort, formatTime } from "@/lib/date";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { listAuditLogs } from "@/modules/settings/queries";

export const metadata: Metadata = { title: "Audit log" };

export default async function AuditPage() {
  const user = await requireUser("/admin/audit");
  // Data hanya dibaca kalau berhak; query juga memeriksa izin sendiri.
  if (!can(user.role, "audit.read")) return <Forbidden />;
  const logs = await listAuditLogs(user, 100);

  return (
    <div className="space-y-6">
      <PageHeader title="Audit log" description="100 aktivitas terakhir, terbaru di atas." />
      {logs.length === 0 ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ScrollTextIcon />
            </EmptyMedia>
            <EmptyTitle>Belum ada aktivitas tercatat.</EmptyTitle>
            <EmptyDescription>Setiap login dan perubahan data akan tercatat di sini.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="overflow-x-auto rounded-md border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-36">Waktu (WIB)</TableHead>
                <TableHead>Pengguna</TableHead>
                <TableHead>Aksi</TableHead>
                <TableHead className="hidden sm:table-cell">Data</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.map((log) => (
                <TableRow key={log.id} className="h-10">
                  <TableCell className="tabular whitespace-nowrap text-muted-foreground">
                    {formatDateShort(log.at)} {formatTime(log.at)}
                  </TableCell>
                  <TableCell>{log.actor?.name ?? "Sistem"}</TableCell>
                  <TableCell className="font-mono text-xs">{log.action}</TableCell>
                  <TableCell className="hidden font-mono text-xs text-muted-foreground sm:table-cell">
                    {log.entity}
                    {log.entityId ? ` · ${log.entityId}` : ""}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
