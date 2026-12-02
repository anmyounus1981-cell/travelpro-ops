"use client";

import Script from "next/script";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { contactIssue, passengerCountIssue, travelIssue, type InquiryFieldIssue } from "@/lib/inquiry-form-validation";
import { offerService, type PublicOffer } from "@/lib/offers";
import { inquiryMessage, travelCopy, type TravelLanguage } from "@/lib/travel-language";
import { submitLandingInquiry } from "./actions";
import styles from "./page.module.css";

type Widget = {
  render: (element: HTMLElement, options: {
    sitekey: string;
    action: string;
    language: TravelLanguage;
    "response-field": boolean;
    callback: (token: string) => void;
    "expired-callback": () => void;
    "error-callback": () => void;
  }) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};

function turnstile() {
  return (window as Window & { turnstile?: Widget }).turnstile;
}

type SubmissionStatus =
  | { kind: "success"; receipt: string; duplicate: boolean }
  | { kind: "failure" | "retry"; message?: string }
  | { kind: "conflict" };

function validateForm(form: HTMLFormElement, payload: FormData): InquiryFieldIssue | undefined {
  const text = (name: string) => String(payload.get(name) ?? "").trim();
  const contact = contactIssue({
    clientType: text("clientType"), companyName: text("corporateClient"),
    contactName: text("contactName"), contactEmail: text("contactEmail"), contactPhone: text("contactPhone"),
  });
  if (contact) return contact;

  for (const field of ["departureDate", "returnDate", "passengerCount"] as const) {
    const input = form.elements.namedItem(field);
    if (input instanceof HTMLInputElement && input.validity.badInput) {
      return field === "passengerCount"
        ? passengerCountIssue("invalid")
        : { field, message: "Enter a valid travel date." };
    }
  }

  return travelIssue({
    origin: text("origin"), destination: text("destination"),
    departureDate: text("departureDate"), returnDate: text("returnDate"),
  }) ?? passengerCountIssue(text("passengerCount"));
}

export default function InquiryForm({ siteKey, offer, language }: { siteKey: string; offer?: PublicOffer; language: TravelLanguage }) {
  const copy = travelCopy[language].form;
  const statusId = useId();
  const contactHelpId = useId();
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const pending = useRef<FormData | null>(null);
  const busy = useRef(false);
  const [scriptReady, setScriptReady] = useState(false);
  const [token, setToken] = useState("");
  const [company, setCompany] = useState(false);
  const initialService = offer ? offerService(offer.category) : "flight_booking";
  const [service, setService] = useState(initialService);
  const [submitting, setSubmitting] = useState(false);
  const [retry, setRetry] = useState(false);
  const [status, setStatus] = useState<SubmissionStatus | null>(null);
  const [invalidField, setInvalidField] = useState<InquiryFieldIssue["field"]>();
  const [challengeError, setChallengeError] = useState(false);
  const conflicted = status?.kind === "conflict";

  useEffect(() => {
    if (!scriptReady || !container.current) return;
    const widget = turnstile();
    if (!widget) {
      setChallengeError(true);
      return;
    }

    try {
      const id = widget.render(container.current, {
        sitekey: siteKey, action: "travel_inquiry", language,
        // Send the callback token only in the challenge field.
        "response-field": false,
        callback: value => { setToken(value); setChallengeError(false); },
        "expired-callback": () => setToken(""),
        "error-callback": () => { setToken(""); setChallengeError(true); },
      });
      widgetId.current = id;
      return () => { widgetId.current = null; widget.remove(id); };
    } catch {
      setChallengeError(true);
    }
  }, [scriptReady, siteKey, language]);

  useEffect(() => {
    if (!submitting && !retry) return;
    function confirmLeaving(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", confirmLeaving);
    return () => window.removeEventListener("beforeunload", confirmLeaving);
  }, [submitting, retry]);

  function resetChallenge() {
    setToken("");
    if (widgetId.current === null) return;
    try {
      const widget = turnstile();
      if (!widget) throw new Error("Security check is unavailable.");
      setChallengeError(false);
      widget.reset(widgetId.current);
    } catch {
      setChallengeError(true);
    }
  }

  function fieldFeedback(name: InquiryFieldIssue["field"], helpId?: string) {
    const invalid = invalidField === name;
    return {
      "aria-invalid": invalid || undefined,
      "aria-describedby": [helpId, invalid ? statusId : undefined].filter(Boolean).join(" ") || undefined,
    };
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || !token || conflicted) return;
    const form = event.currentTarget;
    const previous = pending.current;
    const payload = previous ?? new FormData(form);
    if (!previous) {
      const issue = validateForm(form, payload);
      setInvalidField(issue?.field);
      if (issue) {
        setStatus({ kind: "failure", message: issue.message });
        const input = form.elements.namedItem(issue.field);
        if (input instanceof HTMLElement) input.focus();
        return;
      }
      payload.set("requestId", crypto.randomUUID());
      pending.current = payload;
    }

    payload.set("challenge", token);
    busy.current = true;
    setSubmitting(true);
    setStatus(null);
    try {
      const result = await submitLandingInquiry(payload);
      if (result.success && result.outcome === "accepted" && result.receiptId) {
        setStatus({ kind: "success", receipt: result.receiptId, duplicate: result.duplicate });
        pending.current = null;
        setRetry(false);
        setCompany(false);
        setService(initialService);
        form.reset();
      } else if (result.outcome === "conflict") {
        setRetry(false);
        setStatus({ kind: "conflict" });
      } else if (result.outcome === "rejected" && !previous) {
        pending.current = null;
        setStatus({ kind: "failure", message: result.message });
      } else {
        setRetry(true);
        setStatus({ kind: "retry", message: result.outcome === "rejected" ? result.message : undefined });
      }
    } catch {
      setRetry(true);
      setStatus({ kind: "retry" });
    } finally {
      resetChallenge();
      setSubmitting(false);
      busy.current = false;
    }
  }

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <fieldset disabled={submitting || retry || conflicted} className={styles.fields}>
        <div className={styles.grid}>
          <label className={styles.field}>{copy.clientType}
            <select name="clientType" onChange={e => setCompany(e.target.value === "corporate")}>
              <option value="individual">{copy.individual}</option><option value="corporate">{copy.corporate}</option>
            </select>
          </label>
          {offer ? <>
            <input type="hidden" name="offerId" value={offer.id} />
            <input type="hidden" name="serviceType" value={initialService} />
          </> : <label className={styles.field}>{copy.service}
            <select name="serviceType" onChange={e => setService(e.target.value)}>
              <option value="flight_booking">{copy.flight}</option><option value="visa_support">{copy.visa}</option>
              <option value="package">{copy.package}</option><option value="consultation">{copy.consultation}</option>
            </select>
          </label>}
        </div>
        {company && <label className={styles.field}>{copy.company}<input name="corporateClient" {...fieldFeedback("corporateClient")} maxLength={200} required /></label>}
        <label className={styles.field}>{company ? copy.person : copy.name}<input name="contactName" {...fieldFeedback("contactName")} autoComplete="name" maxLength={200} required /></label>
        <p id={contactHelpId}>{copy.contact}</p>
        <div className={styles.grid}>
          <label className={styles.field}>{copy.email}<input name="contactEmail" {...fieldFeedback("contactEmail", contactHelpId)} type="email" autoComplete="email" maxLength={254} /></label>
          <label className={styles.field}>{copy.phone}<input name="contactPhone" {...fieldFeedback("contactPhone", contactHelpId)} type="tel" autoComplete="tel" placeholder="+880…" maxLength={16} /></label>
        </div>
        <div className={styles.grid}>
          <label className={styles.field}>{copy.origin}<input name="origin" {...fieldFeedback("origin")} placeholder="DAC" maxLength={3} /></label>
          <label className={styles.field}>{copy.destination}<input name="destination" {...fieldFeedback("destination")} placeholder="SIN" maxLength={3} /></label>
          <label className={styles.field}>{copy.departure}<input name="departureDate" {...fieldFeedback("departureDate")} type="date" /></label>
          <label className={styles.field}>{copy.returnDate}<input name="returnDate" {...fieldFeedback("returnDate")} type="date" /></label>
          {service === "flight_booking" && <>
            <label className={styles.field}>{copy.passengers}<input name="passengerCount" {...fieldFeedback("passengerCount")} type="number" min={1} max={999} /></label>
            <label className={styles.field}>{copy.cabin}<select name="cabinClass">
              <option value="">{copy.anyCabin}</option><option value="economy">{copy.economy}</option><option value="premium_economy">{copy.premium}</option>
              <option value="business">{copy.business}</option><option value="first">{copy.first}</option>
            </select></label>
          </>}
        </div>
        <label className={styles.field}>{copy.notes}<textarea name="notes" rows={4} maxLength={4000} /></label>
        <div hidden aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      </fieldset>
      <p>{copy.privacy}</p>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" onReady={() => setScriptReady(true)}
        onError={() => setChallengeError(true)} />
      <div ref={container} />
      {challengeError && !conflicted && status?.kind !== "success" && (
        <div role="status" className={styles.error}>
          {copy.challenge}{" "}
          {widgetId.current !== null
            ? <button type="button" onClick={resetChallenge} disabled={submitting}>{copy.resetChallenge}</button>
            : !retry && copy.refreshChallenge}
        </div>
      )}
      {!conflicted && (
        <button className={styles.submitButton} disabled={submitting || !token}>
          {submitting ? copy.sending : retry ? copy.retry : copy.submit}
        </button>
      )}
      <div id={statusId} role="status" aria-live="polite" aria-atomic="true"
        className={status?.kind === "success" ? styles.success : status ? styles.error : undefined}>
        {submitting && copy.sending}
        {status?.kind === "success" && <>
          <p>{status.duplicate ? copy.alreadyReceived : copy.received}</p>
          <p>{copy.reference} <bdi dir="ltr">{status.receipt}</bdi></p>
        </>}
        {status?.kind === "failure" && inquiryMessage(language, status.message ?? "")}
        {status?.kind === "retry" && <>
          <p>{copy.receiptError}</p>
          {status.message && <p>{inquiryMessage(language, status.message)}</p>}
          <p>{copy.retryNotice}</p>
        </>}
        {status?.kind === "conflict" && copy.conflict}
      </div>
    </form>
  );
}
