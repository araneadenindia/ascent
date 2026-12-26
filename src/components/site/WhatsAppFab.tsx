import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { config } from "@/config/config";
import { cn } from "@/lib/utils";

export function WhatsAppFab() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 360);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const message = `Hello ${config.companyName}, I would like to enquire about availability and details.`;

  return (
    <a
      href={`https://wa.me/${config.whatsapp}?text=${encodeURIComponent(message)}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat on WhatsApp"
      className={cn(
        "fixed bottom-5 right-5 z-40 inline-flex h-11 items-center gap-2 rounded-md border border-white/15 bg-nocturne px-4 text-[14.5px] font-medium text-white shadow-lg transition-opacity duration-200 hover:bg-emerald",
        visible ? "opacity-100" : "pointer-events-none opacity-0"
      )}
    >
      <MessageCircle className="size-4 text-champagne" aria-hidden />
      <span className="hidden sm:inline">WhatsApp</span>
    </a>
  );
}
