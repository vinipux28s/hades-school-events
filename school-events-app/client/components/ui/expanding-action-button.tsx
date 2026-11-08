"use client"

import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface ExpandingActionButtonProps extends Omit<React.ComponentProps<typeof Button>, "children"> {
  icon: ReactNode
  label: string
}

export function ExpandingActionButton({
  icon,
  label,
  className,
  variant = "outline",
  size = "sm",
  ...props
}: ExpandingActionButtonProps) {
  return (
    <Button
      variant={variant}
      size={size}
      aria-label={label}
      className={cn(
        "group/action flex items-center justify-start gap-0 overflow-hidden whitespace-nowrap px-2 max-w-[40px] transition-all duration-300 ease-in-out hover:gap-2 hover:max-w-[200px] focus-visible:gap-2 focus-visible:max-w-[200px]",
        className,
      )}
      {...props}
    >
      <span className="shrink-0">{icon}</span>
      <span className="max-w-0 overflow-hidden opacity-0 transition-all duration-200 group-hover/action:max-w-[140px] group-hover/action:opacity-100 group-focus-visible/action:max-w-[140px] group-focus-visible/action:opacity-100">
        {label}
      </span>
    </Button>
  )
}
