// Floating feedback button. Sits bottom-right of every authenticated
// shell (owner + branch — explicitly NOT on admin / marketing / auth).
// Clicking it opens the FeedbackDialog. The dialog mounts inline so we
// don't have to thread refs through the parent layouts.
"use client";
import * as React from "react";
import { motion } from "framer-motion";
import { MessageCirclePlus } from "lucide-react";
import { FeedbackDialog } from "./feedback-dialog";

export function FeedbackButton() {
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <motion.button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Send feedback"
        title="Send feedback"
        initial={{ opacity: 0, scale: 0.85 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        // 56px circular, moss-700 bg, oat icon. z-50 so dialogs/toasts
        // can still overlay (toaster is z-[100] in sonner defaults).
        className="fixed bottom-6 right-6 z-50 grid size-14 place-items-center rounded-full bg-primary-700 text-primary-foreground shadow-[0_8px_24px_-8px_rgba(20,26,16,0.35)] outline-none transition-shadow hover:shadow-[0_12px_28px_-8px_rgba(20,26,16,0.45)] focus-visible:ring-3 focus-visible:ring-primary-300/50"
      >
        <MessageCirclePlus className="size-6" />
      </motion.button>
      <FeedbackDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
