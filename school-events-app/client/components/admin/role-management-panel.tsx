"use client"

import { useMemo, useState } from "react"
import { toast } from "sonner"
import { Shield, UserCog } from "lucide-react"
import { ApiError, useStore } from "@/lib/store"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { Role } from "@/lib/types"

const roleOptions: Role[] = ["student", "organizer"]

export function RoleManagementPanel() {
  const { currentUser, state, setUserRole } = useStore()
  const [savingId, setSavingId] = useState("")

  const users = useMemo(
    () =>
      [...state.users].sort((a, b) => {
        if (a.role !== b.role) return a.role.localeCompare(b.role)
        return a.name.localeCompare(b.name) || a.email.localeCompare(b.email)
      }),
    [state.users],
  )

  if (currentUser?.role !== "superadmin") return null

  const handleRoleChange = async (userId: string, role: Role) => {
    setSavingId(userId)
    try {
      const updated = await setUserRole(userId, role)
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
        {users.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Shield />
              </EmptyMedia>
              <EmptyTitle>No users found</EmptyTitle>
              <EmptyDescription>User accounts will appear here after they sign in.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <p className="mb-4 text-xs text-muted-foreground">
              Visible accounts come from the current app state. Promoting to organizer works against both the legacy and current admin APIs.
            </p>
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
              {users.map((user) => {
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
                              void handleRoleChange(user.id, value as Role)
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
          </>
        )}
      </CardContent>
    </Card>
  )
}
