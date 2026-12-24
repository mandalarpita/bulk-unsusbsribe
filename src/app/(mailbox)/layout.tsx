import { Home } from "@/components/app/home";

/**
 * Every mailbox screen is drawn here, chosen by the address, so filters and the
 * list stay as they were while moving between them. The pages only add titles.
 */
export default function MailboxLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <Home />
      {children}
    </>
  );
}
