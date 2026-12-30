"use client";

import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { request } from "./admin-module";
import { ConfirmAction } from "./post-trash";

export function DashboardTrashButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  return <ConfirmAction label="Move to Trash" icon={<Trash2 size={16} />} question={"Move " + title + " to Trash for 30 days?"}
    action={async () => {
      await request("/admin/profiles/" + encodeURIComponent(id), "DELETE");
      router.refresh();
    }} />;
}
