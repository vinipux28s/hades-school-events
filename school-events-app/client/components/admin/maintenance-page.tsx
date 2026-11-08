"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { useStore, ApiError } from "@/lib/store"
import { fetchAdminMaintenance } from "@/lib/api"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

export function AdminMaintenancePage() {
  const { auth, currentUser } = useStore()
  const [report, setReport] = useState<Awaited<ReturnType<typeof fetchAdminMaintenance>> | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setFailed(false)
    try { setReport(await fetchAdminMaintenance(auth)) }
    catch (error) {
      setFailed(true)
      toast.error(error instanceof ApiError ? `${error.status} - ${error.message}` : "Unable to load report.")
    } finally { setLoading(false) }
  }, [auth])

  useEffect(() => { if (currentUser?.role === "superadmin") void load() }, [currentUser?.role, load])
  if (currentUser?.role !== "superadmin") return null

  return <div className="mx-auto max-w-6xl space-y-5">
    <header className="flex items-center justify-between">
      <div><h1 className="text-2xl font-semibold">Database maintenance</h1>
        <p className="text-sm text-muted-foreground">Invalid records and expired refresh-token sessions.</p></div>
      <Button variant="outline" onClick={() => void load()} disabled={loading}>{loading ? "Loading..." : "Refresh"}</Button>
    </header>
    {failed && !report && <p role="alert" className="text-sm text-destructive">Report could not be loaded.</p>}
    <ReportTable title="Invalid records" empty="No invalid records found" loading={loading && !report} rows={report?.invalidRecords.map(r => [
      r.type, r.id, r.reason, new Date(r.createdAtUtc).toLocaleString(),
    ]) ?? null} headers={["Type", "ID", "Issue", "Created"]} />
    <ReportTable title="Expired sessions" empty="No expired sessions found" loading={loading && !report} rows={report?.expiredSessions.map(s => [
      `${s.userName} (${s.userEmail})`, s.id, new Date(s.createdAtUtc).toLocaleString(), new Date(s.expiresAtUtc).toLocaleString(),
    ]) ?? null} headers={["User", "Session ID", "Created", "Expired"]} />
  </div>
}

function ReportTable({ title, empty, loading, rows, headers }: {
  title: string; empty: string; loading: boolean; rows: string[][] | null; headers: string[]
}) {
  return <Card><CardHeader className="flex-row items-center justify-between">
    <CardTitle>{title}</CardTitle>{rows && <Badge variant="outline">{rows.length}</Badge>}
  </CardHeader><CardContent>{loading ? <p className="text-sm text-muted-foreground">Loading...</p> :
    rows === null ? <p className="text-sm text-muted-foreground">No report available.</p> :
    rows.length === 0 ? <p className="text-sm text-muted-foreground">{empty}</p> :
    <div className="max-h-96 overflow-auto"><Table><TableHeader><TableRow>{headers.map(h => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
      <TableBody>{rows.map((row, i) => <TableRow key={`${row[1]}-${i}`}>{row.map((cell, j) =>
        <TableCell key={j} className={j === 1 ? "font-mono text-xs" : "whitespace-normal"}>{cell}</TableCell>)}</TableRow>)}</TableBody>
    </Table></div>}</CardContent></Card>
}
