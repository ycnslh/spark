'use client';

import * as React from 'react';
import { cn } from 'cn';
import { Toast as ToastPrimitive } from 'radix-ui';
import { CircleCheckIcon, InfoIcon, OctagonXIcon, TriangleAlertIcon, XIcon } from 'lucide-react';

type ToastVariant = 'default' | 'success' | 'warning' | 'error';

interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
}

const listeners = new Set<(item: ToastItem) => void>();
let nextId = 1;

function push(message: string, variant: ToastVariant) {
  const item = { id: nextId++, message, variant };
  for (const listener of listeners) listener(item);
}

export const toast = {
  success: (message: string) => push(message, 'success'),
  error: (message: string) => push(message, 'error'),
  warning: (message: string) => push(message, 'warning'),
  info: (message: string) => push(message, 'default'),
};

const VARIANT_CLASSES: Record<ToastVariant, string> = {
  default: 'border-border bg-popover text-popover-foreground',
  success:
    'border-emerald-600/30 bg-emerald-50 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-50',
  warning: 'border-amber-600/30 bg-amber-50 text-amber-950 dark:bg-amber-950 dark:text-amber-50',
  error: 'border-destructive/30 bg-destructive/10 text-foreground',
};

const VARIANT_ICONS: Record<ToastVariant, React.ReactNode> = {
  default: <InfoIcon className="size-4" aria-hidden="true" />,
  success: (
    <CircleCheckIcon className="size-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
  ),
  warning: (
    <TriangleAlertIcon className="size-4 text-amber-700 dark:text-amber-400" aria-hidden="true" />
  ),
  error: <OctagonXIcon className="text-destructive size-4" aria-hidden="true" />,
};

export function Toaster() {
  const [items, setItems] = React.useState<ToastItem[]>([]);

  React.useEffect(() => {
    const listener = (item: ToastItem) => setItems((previous) => [...previous, item]);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  return (
    <ToastPrimitive.Provider swipeDirection="right">
      {items.map((item) => (
        <ToastPrimitive.Root
          key={item.id}
          open
          duration={5000}
          onOpenChange={(open) => {
            if (!open) setItems((previous) => previous.filter((entry) => entry.id !== item.id));
          }}
          className={cn(
            'pointer-events-auto flex w-full items-center gap-3 rounded-lg border p-3 shadow-lg',
            'data-[state=open]:animate-in data-[state=open]:slide-in-from-top-2 data-[state=closed]:animate-out data-[state=closed]:fade-out-80',
            VARIANT_CLASSES[item.variant]
          )}
        >
          {VARIANT_ICONS[item.variant]}
          <ToastPrimitive.Title className="flex-1 text-sm font-medium">
            {item.message}
          </ToastPrimitive.Title>
          <ToastPrimitive.Close
            className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 rounded-md p-1 transition-colors focus-visible:ring-3 focus-visible:outline-none"
            aria-label="Fermer la notification"
          >
            <XIcon className="size-4" aria-hidden="true" />
          </ToastPrimitive.Close>
        </ToastPrimitive.Root>
      ))}
      <ToastPrimitive.Viewport className="fixed top-3 right-0 left-0 z-[100] flex max-h-svh w-full flex-col items-center gap-2 p-3 sm:left-auto sm:w-96 sm:items-end" />
    </ToastPrimitive.Provider>
  );
}
