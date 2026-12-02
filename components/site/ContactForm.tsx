"use client";

import { useState } from "react";

type Strings = Record<string, string>;

export type ContactFormProps = {
  strings: Strings;
};

/** The site's own contact form: it posts to the site's Worker and reports
 *  what happened in the status line below the button. */
export default function ContactForm({ strings }: ContactFormProps) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setStatus(strings.contactSending ?? "Sending…");
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: String(data.get("email") ?? ""),
          message: String(data.get("message") ?? ""),
        }),
      });
      const body = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (response.ok && body.ok) {
        setStatus(strings.contactSent ?? "Your message was stored. We will reply by email.");
        form.reset();
      } else {
        setStatus(
          body.error ??
            strings.contactFailed ??
            "The message was not stored. Please write to us again in a moment.",
        );
      }
    } catch {
      setStatus(
        strings.contactFailed ??
          "The message was not stored. Please write to us again in a moment.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="vr-contact-form" data-shipsite-contact onSubmit={handleSubmit}>
      <div className="field">
        <label htmlFor="contact-email">{strings.contactEmailLabel ?? "Your email"}</label>
        <input
          className="input"
          id="contact-email"
          name="email"
          type="email"
          autoComplete="email"
          required
        />
      </div>
      <div className="field">
        <label htmlFor="contact-message">{strings.contactMessageLabel ?? "Message"}</label>
        <textarea className="textarea" id="contact-message" name="message" rows={7} required />
      </div>
      <button className="btn btn--primary" type="submit" disabled={busy}>
        {busy ? strings.contactSending ?? "Sending…" : strings.contactSubmit ?? "Send message"}
      </button>
      <p className="vr-status" data-shipsite-status role="status" aria-live="polite">
        {status}
      </p>
    </form>
  );
}
