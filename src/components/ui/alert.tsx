import * as React from "react"
import { cn } from "cn"

function Alert({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & { variant?: "default" | "destructive" }) {
  return (
    <div
      data-slot="alert"
      role="alert"
      className={cn(
        "w-full border-l-8 bg-card px-4 py-3 text-card-foreground",
        variant === "destructive" ? "border-post" : "border-sun",
        className
      )}
      {...props}
    />
  )
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="alert-title" className={cn("font-bold", className)} {...props} />
}

function AlertDescription({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="alert-description" className={cn("text-pretty", className)} {...props} />
}

export { Alert, AlertTitle, AlertDescription }
