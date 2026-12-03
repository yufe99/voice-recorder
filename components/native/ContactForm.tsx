"use client";

import { useState, type FormEvent } from "react";

// The contact form posts to this site's own Worker. With JavaScript the page
// stays where it is and the visitor is told what happened; without it the
// native form still posts to the same endpoint and the Worker answers.
export default function ContactForm() {
  const [status, setStatus] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new URLSearchParams();
    for (const [key, value] of new FormData(form).entries()) {
      body.append(key, typeof value === "string" ? value : String(value));
    }
    setState("sending");
    setStatus("Sending your message…");
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded; charset=UTF-8" },
        body: body.toString(),
      });
      const raw = await response.text();
      let ok = false;
      try {
        ok = Boolean((JSON.parse(raw) as { ok?: boolean }).ok);
      } catch {
        ok = false;
      }
      if (ok) {
        setState("sent");
        setStatus("Your message was sent. It is kept in this site's own database and nothing you typed went anywhere else.");
        form.reset();
      } else {
        setState("error");
        setStatus("Your message could not be sent. Check the email address and try again.");
      }
    } catch {
      setState("error");
      setStatus("Your message could not be sent. Check your connection and try again.");
    }
  }

  return (
    <form className="vr-form" data-shipsite-contact method="post" action="/api/_site/contact" onSubmit={submit}>
      <div className="field">
        <label htmlFor="contact-name">Your name</label>
        <input className="input" id="contact-name" name="name" type="text" autoComplete="name" required />
      </div>
      <div className="field">
        <label htmlFor="contact-email">Email address</label>
        <input className="input" id="contact-email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="field">
        <label htmlFor="contact-message">Your message</label>
        <textarea className="textarea" id="contact-message" name="message" rows={7} required />
      </div>
      <button className="btn btn--primary" type="submit" disabled={state === "sending"}>
        {state === "sending" ? "Sending…" : "Send message"}
      </button>
      <p className="vr-form-status" data-shipsite-status data-state={state} role="status" aria-live="polite">
        {status}
      </p>
    </form>
  );
}
