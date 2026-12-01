import { createPortal } from "react-dom";
import { CONTACT } from "./contact";

/* Floating "chat with us" button shown on every page (hidden on the Contact page itself).
   Rendered straight into <body>: .site-shell uses CSS perspective, which would otherwise make
   "position: fixed" stick to the bottom of the whole page instead of the screen. */
export default function ContactFab() {
  return createPortal(
    <a
      className="cfab"
      href={CONTACT.whatsapp}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with us on WhatsApp"
    >
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
        <path fill="currentColor" d="M16.04 3C9.4 3 4 8.38 4 15.02c0 2.12.55 4.19 1.6 6.02L4 29l8.14-1.56a12.04 12.04 0 0 0 3.9.65C22.68 28.1 28 22.7 28 16.06 28 9.4 22.68 3 16.04 3Zm0 22.07c-1.2 0-2.37-.32-3.4-.93l-.25-.15-4.83.93.97-4.7-.16-.26a9.2 9.2 0 0 1-1.4-4.94c0-5.1 4.16-9.25 9.28-9.25 5.1 0 9.27 4.15 9.27 9.25 0 5.1-4.17 9.05-9.48 9.05Zm5.08-6.9c-.28-.14-1.65-.82-1.9-.91-.26-.1-.44-.14-.63.14-.18.28-.72.9-.88 1.1-.16.18-.32.2-.6.07-.28-.14-1.18-.43-2.25-1.38-.83-.74-1.39-1.65-1.55-1.93-.16-.28-.02-.43.12-.57.13-.12.28-.32.42-.48.14-.16.18-.28.28-.46.09-.19.05-.35-.02-.49-.07-.14-.63-1.5-.86-2.06-.23-.54-.46-.47-.63-.48h-.54c-.19 0-.49.07-.75.35-.25.28-.98.96-.98 2.34 0 1.38 1.01 2.7 1.15 2.9.14.18 1.97 3.02 4.8 4.24.67.29 1.2.46 1.6.6.67.2 1.28.18 1.76.1.54-.08 1.65-.67 1.88-1.32.23-.65.23-1.2.16-1.32-.07-.12-.25-.18-.53-.32Z"/>
      </svg>
      <span className="cfab-label">Chat with us</span>
    </a>,
    document.body
  );
}
