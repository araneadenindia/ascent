import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { AlertCircle, Loader2, MessageCircle, Phone, Send } from "lucide-react";
import { useGoogleReCaptcha } from "react-google-recaptcha-v3";
import { config } from "@/config/config";

const schema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(100),
  phone: z
    .string()
    .trim()
    .min(7, "Please enter a valid phone number")
    .max(20)
    .regex(/^[+()\d\s-]+$/, "Use digits, spaces, +, ( ) or -"),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address")
    .max(160)
    .optional()
    .or(z.literal("")),
  enquiryType: z.string().min(1, "Please choose an enquiry type"),
  eventDate: z.string().optional(),
  guests: z.string().optional(),
  message: z.string().trim().max(1000, "Message cannot exceed 1000 characters").optional(),
});

type FormValues = z.infer<typeof schema>;

export const enquiryCategories = [
  "Destination Wedding",
  "Resort Stay",
  "Corporate or Convention",
  "Schedule a Site Visit",
  "General Enquiry",
] as const;

interface EnquiryFormProps {
  compact?: boolean;
  initialType?: string;
  initialDate?: string;
  initialGuests?: string;
}

export function EnquiryForm({
  compact = false,
  initialType,
  initialDate,
  initialGuests,
}: EnquiryFormProps) {
  const [submitting, setSubmitting] = useState(false);
  const [backendStatus, setBackendStatus] = useState<"checking" | "ready" | "unconfigured">("checking");
  const [endpointUrl, setEndpointUrl] = useState("");
  const [draftMessage, setDraftMessage] = useState<string | null>(null);
  const { executeRecaptcha } = useGoogleReCaptcha();

  useEffect(() => {
    let active = true;
    fetch("/apiEndpoint.json")
      .then((res) => (res.ok ? res.json() : { enquiryUrl: "" }))
      .then((data) => {
        if (!active) return;
        const url = typeof data?.enquiryUrl === "string" ? data.enquiryUrl.trim() : "";
        setEndpointUrl(url);
        setBackendStatus(url ? "ready" : "unconfigured");
      })
      .catch(() => {
        if (!active) return;
        setBackendStatus("unconfigured");
      });
    return () => {
      active = false;
    };
  }, []);

  const validInitialType =
    initialType && enquiryCategories.includes(initialType as (typeof enquiryCategories)[number])
      ? initialType
      : "Destination Wedding";

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: "",
      phone: "",
      email: "",
      enquiryType: validInitialType,
      eventDate: initialDate ?? "",
      guests: initialGuests ?? "",
      message: "",
    },
  });

  const watchedType = watch("enquiryType");

  const buildWhatsAppMessage = (values: FormValues) => {
    return [
      `Hello ${config.companyName},`,
      `Enquiry: ${values.enquiryType}`,
      `Name: ${values.name}`,
      `Phone: ${values.phone}`,
      values.email ? `Email: ${values.email}` : null,
      values.eventDate ? `Preferred date: ${values.eventDate}` : null,
      values.guests ? `Estimated guests: ${values.guests}` : null,
      values.message ? `Message: ${values.message}` : null,
    ]
      .filter(Boolean)
      .join("\n");
  };

  const onSubmit = async (values: FormValues) => {
    setDraftMessage(null);

    if (backendStatus !== "ready" || !endpointUrl) {
      setDraftMessage(buildWhatsAppMessage(values));
      toast.info("Send your enquiry directly via WhatsApp or phone.");
      return;
    }

    setSubmitting(true);
    try {
      const recaptchaToken = executeRecaptcha
        ? await executeRecaptcha("enquiry_form")
        : "";

      const response = await fetch(endpointUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          FromMail: values.email || "",
          EmailSubject: `New ${values.enquiryType} enquiry`,
          EmailBody: buildWhatsAppMessage(values),
          EntityName: "ascentecoresorts",
          recaptchaToken,
        }),
      });

      if (!response.ok) {
        throw new Error(`Submission failed: ${response.status}`);
      }

      toast.success("Enquiry received. Our team will reach out within one business day.");
      reset();
    } catch {
      setDraftMessage(buildWhatsAppMessage(values));
      toast.error("Could not send online right now. Please use WhatsApp or call us.");
    } finally {
      setSubmitting(false);
    }
  };

  const fieldClass =
    "w-full border-b border-input bg-transparent py-3 text-base text-foreground transition-colors duration-150 placeholder:text-muted-foreground/75 focus:border-nocturne focus:outline-none";
  const labelClass = "block text-[15px] font-medium text-nocturne";

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="grid gap-6"
      noValidate
      aria-label="Enquiry form"
    >
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor="enquiry-name" className={labelClass}>
            Full name
          </label>
          <input
            id="enquiry-name"
            autoComplete="name"
            placeholder="Your full name"
            className={fieldClass}
            aria-invalid={Boolean(errors.name)}
            {...register("name")}
          />
          {errors.name && (
            <p className="mt-1.5 text-xs text-destructive" role="alert">
              {errors.name.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="enquiry-phone" className={labelClass}>
            Phone or WhatsApp
          </label>
          <input
            id="enquiry-phone"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+91 99661 30202"
            className={`${fieldClass} tabular-nums`}
            aria-invalid={Boolean(errors.phone)}
            {...register("phone")}
          />
          {errors.phone && (
            <p className="mt-1.5 text-xs text-destructive" role="alert">
              {errors.phone.message}
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor="enquiry-email" className={labelClass}>
            Email (optional)
          </label>
          <input
            id="enquiry-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            className={fieldClass}
            aria-invalid={Boolean(errors.email)}
            {...register("email")}
          />
          {errors.email && (
            <p className="mt-1.5 text-xs text-destructive" role="alert">
              {errors.email.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="enquiry-type" className={labelClass}>
            Enquiry category
          </label>
          <select id="enquiry-type" className={fieldClass} {...register("enquiryType")}>
            {enquiryCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {!compact && (
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <label htmlFor="enquiry-date" className={labelClass}>
              {watchedType === "Resort Stay" ? "Check-in date" : "Preferred event date"}
            </label>
            <input
              id="enquiry-date"
              type="date"
              className={`${fieldClass} tabular-nums`}
              {...register("eventDate")}
            />
          </div>

          <div>
            <label htmlFor="enquiry-guests" className={labelClass}>
              Estimated guests
            </label>
            <input
              id="enquiry-guests"
              inputMode="numeric"
              placeholder="e.g. 300"
              className={`${fieldClass} tabular-nums`}
              {...register("guests")}
            />
          </div>
        </div>
      )}

      <div>
        <label htmlFor="enquiry-message" className={labelClass}>
          Tell us about your event (optional)
        </label>
        <textarea
          id="enquiry-message"
          rows={compact ? 2 : 3}
          placeholder="Dates, room count, ceremony requirements, or questions."
          className={`${fieldClass} resize-y`}
          {...register("message")}
        />
        {errors.message && (
          <p className="mt-1.5 text-xs text-destructive" role="alert">
            {errors.message.message}
          </p>
        )}
      </div>

      {draftMessage && (
        <div role="status" className="rounded-md bg-travertine p-5 text-sm text-nocturne">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-bronze" aria-hidden />
            <div className="space-y-3">
              <p className="leading-relaxed">
                Online email submission is not connected on this server yet. Send your prepared enquiry directly on WhatsApp or call our front desk:
              </p>
              <div className="flex flex-wrap gap-3">
                <a
                  href={`https://wa.me/${config.whatsapp}?text=${encodeURIComponent(draftMessage)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary h-11 px-5 text-[14.5px]"
                >
                  <MessageCircle className="size-4" aria-hidden />
                  Send on WhatsApp
                </a>
                <a
                  href={`tel:${config.phoneHref}`}
                  className="inline-flex h-11 items-center gap-2 rounded-md border border-nocturne/30 bg-white px-5 text-[14.5px] font-medium text-nocturne tabular-nums transition-colors duration-150 hover:border-nocturne"
                >
                  <Phone className="size-4" aria-hidden />
                  {config.phone}
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="pt-2">
        <button
          type="submit"
          disabled={submitting || backendStatus === "checking"}
          className="btn-primary w-full px-7 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden />
              Sending
            </>
          ) : (
            <>
              <Send className="size-4" aria-hidden />
              {backendStatus === "unconfigured" ? "Prepare Enquiry" : "Send Enquiry"}
            </>
          )}
        </button>
      </div>
    </form>
  );
}
