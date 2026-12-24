import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-[0.95rem] font-semibold whitespace-nowrap transition-[background-color,transform] duration-100 select-none active:not-aria-[haspopup]:translate-y-0.5 disabled:pointer-events-none disabled:opacity-50 data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-[1.15rem] [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-sun text-[#14204a] hover:bg-[#ffdd66]",
        leave: "bg-post text-white hover:bg-[#b92614]",
        // White paper on the table.
        paper: "bg-card text-card-foreground hover:bg-muted",
        // Outlined, on the table.
        line: "border-2 border-white/45 text-white hover:border-white hover:bg-white/10",
        // On white panels.
        secondary: "bg-muted text-card-foreground hover:bg-border",
        // Takes the colour of what it lies on.
        ghost: "hover:bg-current/10",
      },
      size: {
        default: "h-11 px-4",
        big: "h-14 px-7 text-lg [&_svg]:size-5",
        icon: "size-11",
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
