import { AppShell } from "@/components/shell/AppShell";

export default function DashLayout({ children }: LayoutProps<"/">) {
  const devHint = process.env.NODE_ENV !== "production" && !process.env.ADMIN_TOKEN;
  return <AppShell devHint={devHint}>{children}</AppShell>;
}
