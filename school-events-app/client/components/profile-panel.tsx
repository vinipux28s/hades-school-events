"use client"

import { useState } from "react"
import { toast } from "sonner"
import { ApiError, useStore } from "@/lib/store"
import { RoleManagementPanel } from "@/components/admin/role-management-panel"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel, FieldDescription } from "@/components/ui/field"

export function ProfilePanel() {
  const { currentUser, updateProfile } = useStore()
  const [name, setName] = useState(currentUser?.name ?? "")

  if (!currentUser) return null

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await updateProfile({ name })
      toast.success("Profile updated.")
    } catch (err) {
      if (err instanceof ApiError) toast.error(`${err.status} - ${err.message}`)
      else toast.error("Could not update profile.")
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Your profile</CardTitle>
              <CardDescription>Update your display name.</CardDescription>
            </div>
            <Badge variant="outline" className="font-mono text-[0.7rem] uppercase tracking-wide">
              {currentUser.role}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="profile-name">Display name</FieldLabel>
                <Input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field>
                <FieldLabel htmlFor="profile-email">Email</FieldLabel>
                <Input
                  id="profile-email"
                  type="email"
                  value={currentUser.email}
                  disabled
                  readOnly
                />
                <FieldDescription>Email is managed by your authentication provider and cannot be changed here.</FieldDescription>
              </Field>
              <Button type="submit">Save changes</Button>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>

      <RoleManagementPanel />
    </div>
  )
}
