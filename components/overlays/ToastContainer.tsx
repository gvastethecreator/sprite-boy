import { Toaster, createToaster } from "@/the-kit/components/ui/toast";
import { useEffect, useState } from "react";
import type { ToastData } from "../../types";

interface ToastContainerProps {
  toasts: ToastData[];
  onRemove: (id: string) => void;
}

export default function ToastContainer({ toasts, onRemove }: ToastContainerProps) {
  const [manager] = useState(() => createToaster());
  useEffect(() => {
    const visible = manager.toasts();
    for (const item of visible) {
      if (!toasts.some((t) => t.id === item.id)) manager.dismiss(item.id);
    }
    for (const { id, msg, type } of toasts) {
      if (visible.some((item) => item.id === id)) continue;
      manager({ id, title: msg, type, onDismiss: () => onRemove(id) });
    }
  }, [toasts, onRemove, manager]);

  return <Toaster manager={manager} className="bottom-[calc(env(safe-area-inset-bottom)+4rem)] sm:bottom-6" />;
}
