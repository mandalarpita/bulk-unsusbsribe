import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-semibold whitespace-nowrap transition-[background-color,transform] duration-100 select-none active:not-aria-[haspopup]:translate-y-0.5 disabled:pointer-events-none disabled:opacity-50 data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-on-primary hover:bg-primary-hover",
        leave: "bg-post text-white hover:bg-[#a34a35]",
        // White paper on the table.
        paper: "bg-card text-card-foreground shadow-soft hover:bg-muted",
        // Quieter, on the table.
        line: "bg-on-table/7 text-on-table hover:bg-on-table/12",
        // On white panels.
        secondary: "bg-muted text-card-foreground hover:bg-border",
        // Takes the colour of what it lies on.
        ghost: "hover:bg-current/10",
      },
      size: {
        default: "h-11 px-4 pointer-fine:h-9 pointer-fine:px-3.5",
        big: "h-12 px-6 text-base",
        icon: "size-11 pointer-fine:size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
