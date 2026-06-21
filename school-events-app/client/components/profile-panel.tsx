"use client"

import { useState } from "react"
import { toast } from "sonner"
import { ApiError, useStore } from "@/lib/store"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel, FieldDescription } from "@/components/ui/field"

export function ProfilePanel() {
  const { currentUser, updateProfile } = useStore()
  const [name, setName] = useState(currentUser?.name ?? "")
  const [email, setEmail] = useState(currentUser?.email ?? "")

  if (!currentUser) return null

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    try {
      updateProfile({ name, email })
      toast.success("Profile updated.")
    } catch (err) {
      if (err instanceof ApiError) toast.error(`${err.status} - ${err.message}`)
      else toast.error("Could not update profile.")
    }
  }

  return (
    <div className="mx-auto max-w-xl">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <div>
              <CardTitle>Your profile</CardTitle>
              <CardDescription>Update your display name and email.</CardDescription>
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
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <FieldDescription>Used as the recipient for notification emails.</FieldDescription>
              </Field>
              <Button type="submit">Save changes</Button>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
