// Shared Framer Motion variants. Use these via `import { fadeUp } from
// "@/lib/motion"` so timing + easing stay consistent across pages. Keep this
// list small — heavy motion done well means a few well-tuned curves, not
// dozens of bespoke transitions.
import type { Variants, Transition } from "framer-motion";

const ease: Transition["ease"] = [0.16, 1, 0.3, 1];

// Page-level enter. Use as motion.div initial/animate, or with the variants
// shape via `variants={pageEnterVariants} initial="initial" animate="animate"`.
export const pageEnter = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.32, ease },
};

// List stagger container — pair with `staggerItem` on each child.
export const stagger: Variants = {
  animate: { transition: { staggerChildren: 0.05, delayChildren: 0.1 } },
};

export const staggerItem: Variants = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.32, ease } },
};

// Scroll-triggered fade-up. Use whileInView with `viewport={{ once: true }}`
// — never replay; once a section is seen we stop animating it.
export const fadeUp = {
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-50px" },
  transition: { duration: 0.5, ease },
};

// Card hover lift. Apply directly to motion.div or compose with className.
export const cardHover = {
  whileHover: { y: -2, transition: { duration: 0.22, ease } },
  whileTap: { y: 0, scale: 0.99 },
};

// Button press — tiny lift + tap scale. Spec: feel responsive, not slow.
export const buttonPress = {
  whileHover: { y: -1 },
  whileTap: { scale: 0.97, y: 0 },
  transition: { duration: 0.16, ease },
};
