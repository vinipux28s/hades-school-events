"use client"

import { FormEvent, useState } from "react"
import { toast } from "sonner"
import { Search, Shield, UserCog } from "lucide-react"
import { fetchAdminUsers, updateAdminUserRole } from "@/lib/api"
import { ApiError, useStore } from "@/lib/store"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { Role, User } from "@/lib/types"

const roleOptions: Role[] = ["student", "organizer"]

export function RoleManagementPanel() {
  const { auth, currentUser } = useStore()
  const [query, setQuery] = useState("")
  const [searched, setSearched] = useState(false)
  const [loading, setLoading] = useState(false)
  const [savingId, setSavingId] = useState("")
  const [results, setResults] = useState<User[]>([])

  if (currentUser?.role !== "superadmin") return null

  const handleSearch = async (event?: FormEvent) => {
    event?.preventDefault()
    const normalized = query.trim()
    if (!normalized) {
      setResults([])
      setSearched(false)
      return
    }

    setLoading(true)
    setSearched(true)
    try {
      const users = await fetchAdminUsers(auth, normalized)
      setResults(users ?? [])
    } catch (err) {
      if (err instanceof ApiError) toast.error(`${err.status} - ${err.message}`)
      else toast.error("Could not search users.")
      setResults([])
    } finally {
      setLoading(false)
    }
  }

  const handleRoleChange = async (user: User, role: Role) => {
    setSavingId(user.id)
    try {
      const updated = await updateAdminUserRole(auth, user, role)
      setResults((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)))
      toast.success(`${updated.name} is now ${updated.role}.`)
    } catch (err) {
      if (err instanceof ApiError) toast.error(`${err.status} - ${err.message}`)
      else toast.error("Could not update user role.")
    } finally {
      setSavingId("")
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-full border bg-muted">
            <UserCog className="size-4" />
          </div>
          <div>
            <CardTitle>User roles</CardTitle>
            <CardDescription>Promote students to organizers or revert organizers back to students.</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={(event) => void handleSearch(event)} className="mb-4 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by display name or email"
              className="pl-9"
            />
          </div>
          <Button type="submit" disabled={loading || !query.trim()}>
            {loading ? "Searching..." : "Search"}
          </Button>
        </form>

        {!searched ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Search />
              </EmptyMedia>
              <EmptyTitle>Search for a user</EmptyTitle>
              <EmptyDescription>Find accounts by username or email before changing roles.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : results.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Shield />
              </EmptyMedia>
              <EmptyTitle>No users found</EmptyTitle>
              <EmptyDescription>Try a different username or email search.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="rounded-xl border bg-card/40">
            <div className="hidden max-h-[28rem] overflow-x-auto overflow-y-auto app-scrollbar md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Current role</TableHead>
                    <TableHead className="w-44">Assign role</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {results.map((user) => {
                    const isSelf = user.id === currentUser.id
                    const isSuperAdmin = user.role === "superadmin"
                    const isLocked = isSelf || isSuperAdmin || savingId === user.id

                    return (
                      <TableRow key={user.id}>
                        <TableCell className="font-medium">{user.name}</TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">{user.email}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="font-mono text-[0.7rem] uppercase tracking-wide">
                            {user.role}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {isSuperAdmin ? (
                            <span className="text-xs text-muted-foreground">Protected</span>
                          ) : isSelf ? (
                            <span className="text-xs text-muted-foreground">Current account</span>
                          ) : (
                            <div className="flex items-center gap-2">
                              <Select
                                value={user.role}
                                onValueChange={(value) => {
                                  if (value === user.role) return
                                  void handleRoleChange(user, value as Role)
                                }}
                              >
                                <SelectTrigger size="sm" className="w-full">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent align="end">
                                  {roleOptions.map((role) => (
                                    <SelectItem key={role} value={role} disabled={isLocked}>
                                      {role}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              {savingId === user.id && (
                                <Button variant="ghost" size="sm" disabled>
                                  Saving...
                                </Button>
                              )}
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
            <div className="flex flex-col gap-3 p-3 md:hidden">
              {results.map((user) => {
                const isSelf = user.id === currentUser.id
                const isSuperAdmin = user.role === "superadmin"
                const isLocked = isSelf || isSuperAdmin || savingId === user.id

                return (
                  <div key={user.id} className="rounded-lg border bg-background/60 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="break-words font-medium">{user.name}</p>
                      <Badge variant="outline" className="font-mono text-[0.7rem] uppercase tracking-wide">
                        {user.role}
                      </Badge>
                    </div>
                    <p className="mt-1 break-all font-mono text-xs text-muted-foreground">{user.email}</p>
                    <div className="mt-3">
                      {isSuperAdmin ? (
                        <span className="text-xs text-muted-foreground">Protected</span>
                      ) : isSelf ? (
                        <span className="text-xs text-muted-foreground">Current account</span>
                      ) : (
                        <Select
                          value={user.role}
                          onValueChange={(value) => {
                            if (value === user.role) return
                            void handleRoleChange(user, value as Role)
                          }}
                        >
                          <SelectTrigger size="sm" className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent align="end">
                            {roleOptions.map((role) => (
                              <SelectItem key={role} value={role} disabled={isLocked}>
                                {role}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
