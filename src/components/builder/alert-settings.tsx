"use client";

import { Mail, MessageSquare, Smartphone, Webhook, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { newsLabels, type NewsKind, type Severity } from "@/lib/alerts";
import type { AlertRules } from "@/lib/stacks";
import { Panel } from "../app/panel";
import { buttonClass } from "../button";
import { statusStyles } from "../status";

const channels = [
  { name: "Email", icon: Mail, ready: true },
  { name: "Slack", icon: MessageSquare, ready: false },
  { name: "SMS", icon: Smartphone, ready: false },
  { name: "Webhook", icon: Webhook, ready: false },
];

const severityOptions: { value: Severity; label: string; hint: string }[] = [
  { value: "critical", label: "Critical only", hint: "CVSS 9.0 and up" },
  { value: "high", label: "High and above", hint: "CVSS 7.0 and up" },
  { value: "medium", label: "Medium and above", hint: "CVSS 4.0 and up" },
  { value: "low", label: "Everything", hint: "Any score" },
];

const newsOptions: { value: NewsKind; hint: string }[] = [
  { value: "end-of-life", hint: "A version you may run stops getting security fixes" },
  { value: "incident", hint: "Breaches, outages and compromised packages" },
  { value: "release", hint: "New major versions with breaking changes" },
];

const timingOptions: { value: AlertRules["timing"]; label: string; hint: string }[] = [
  { value: "instant", label: "As soon as it's found", hint: "One email per alert" },
  { value: "daily", label: "Once a day", hint: "One email with everything new" },
];

const EMAIL = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="border-t border-line px-5 py-6 first:border-t-0 sm:px-6">
      <legend className="contents">
        <span className="block text-[15px] font-medium">{title}</span>
      </legend>
      {hint && <p className="mt-1 text-sm text-ink-2">{hint}</p>}
      <div className="mt-4">{children}</div>
    </fieldset>
  );
}

function Choice({
  type,
  name,
  label,
  hint,
  checked,
  onChange,
  swatch,
}: {
  type: "radio" | "checkbox";
  name: string;
  label: string;
  hint: string;
  checked: boolean;
  onChange: () => void;
  swatch?: string;
}) {
  return (
    <label
      className={`flex items-start gap-3 rounded-xl border px-4 py-3 transition-colors ${
        checked ? "border-ink-2 bg-raised" : "border-line hover:border-line-strong"
      }`}
    >
      <input type={type} name={name} checked={checked} onChange={onChange} className="mt-0.5 size-4 shrink-0 accent-ink" />
      <span className="min-w-0 text-sm">
        <span className="flex items-center gap-2 font-medium">
          {label}
          {swatch && <span className={`size-2 rounded-full ${swatch}`} aria-hidden="true" />}
        </span>
        <span className="mt-0.5 block text-[13px] text-ink-3">{hint}</span>
      </span>
    </label>
  );
}

type Props = {
  name: string;
  onNameChange: (name: string) => void;
  rules: AlertRules;
  onRulesChange: (rules: AlertRules) => void;
  onBack: () => void;
  onCreate: (rules: AlertRules) => void;
};

export function AlertSettings({ name, onNameChange, rules, onRulesChange, onBack, onCreate }: Props) {
  const id = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [nameError, setNameError] = useState("");
  const [emailError, setEmailError] = useState("");

  // Moving between steps replaces the form, so put focus where the new one starts.
  useEffect(() => nameRef.current?.focus({ preventScroll: true }), []);

  /** Folds the typed address into the list. Returns null if it isn't valid. */
  function commitDraft(): string[] | null {
    const address = draft.trim();
    if (!address) return rules.emails;
    if (!EMAIL.test(address)) {
      setEmailError("Enter a full address, like name@company.com.");
      return null;
    }
    const emails = rules.emails.includes(address) ? rules.emails : [...rules.emails, address];
    onRulesChange({ ...rules, emails });
    setDraft("");
    setEmailError("");
    return emails;
  }

  function submit() {
    const emails = commitDraft();
    if (!name.trim()) {
      setNameError("Give this stack a name.");
      nameRef.current?.focus();
      return;
    }
    if (!emails) {
      emailRef.current?.focus();
      return;
    }
    if (emails.length === 0) {
      setEmailError("Add at least one email address.");
      emailRef.current?.focus();
      return;
    }
    onCreate({ ...rules, emails });
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Panel>
        <div className="px-5 py-6 sm:px-6">
          <label htmlFor={`${id}-name`} className="text-[15px] font-medium">
            Stack name
          </label>
          <input
            ref={nameRef}
            id={`${id}-name`}
            value={name}
            maxLength={60}
            onChange={(event) => {
              setNameError("");
              onNameChange(event.target.value);
            }}
            aria-invalid={nameError !== ""}
            aria-describedby={nameError ? `${id}-name-error` : undefined}
            className="mt-3 h-10 w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm aria-invalid:border-critical"
          />
          {nameError && (
            <p id={`${id}-name-error`} role="alert" className="mt-2 text-[13px] text-critical">
              {nameError}
            </p>
          )}
        </div>

        <div className="border-t border-line px-5 py-6 sm:px-6">
          <h2 className="text-[15px] font-medium">Where to send alerts</h2>
          <ul className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {channels.map(({ name: channel, icon: Icon, ready }) => (
              <li
                key={channel}
                className={`rounded-xl border px-4 py-3 text-sm ${
                  ready ? "border-ink-2 bg-raised" : "border-line text-ink-3"
                }`}
              >
                <Icon className="size-4.5" aria-hidden="true" />
                <p className="mt-2.5 font-medium">{channel}</p>
                <p className="text-[13px] text-ink-3">{ready ? "Selected" : "Coming soon"}</p>
              </li>
            ))}
          </ul>

          <label htmlFor={`${id}-email`} className="mt-5 block text-sm font-medium">
            Email addresses
          </label>
          <div
            className={`mt-2 flex flex-wrap items-center gap-1.5 rounded-lg border bg-canvas p-1.5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink ${
              emailError ? "border-critical" : "border-line-strong"
            }`}
          >
            {rules.emails.map((email) => (
              <span key={email} className="flex h-7 max-w-full items-center gap-1 rounded-md bg-raised pr-1 pl-2.5 text-[13px]">
                <span className="truncate">{email}</span>
                <button
                  type="button"
                  aria-label={`Remove ${email}`}
                  className="grid size-5 shrink-0 place-items-center rounded text-ink-3 hover:text-ink"
                  onClick={() => onRulesChange({ ...rules, emails: rules.emails.filter((entry) => entry !== email) })}
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </span>
            ))}
            <input
              ref={emailRef}
              id={`${id}-email`}
              type="email"
              value={draft}
              placeholder={rules.emails.length > 0 ? "Add another" : "name@company.com"}
              aria-invalid={emailError !== ""}
              aria-describedby={`${id}-email-help`}
              onChange={(event) => {
                setEmailError("");
                setDraft(event.target.value);
              }}
              onKeyDown={(event) => {
                if ((event.key === "Enter" || event.key === ",") && draft.trim()) {
                  event.preventDefault();
                  commitDraft();
                }
              }}
              onBlur={() => EMAIL.test(draft.trim()) && commitDraft()}
              className="h-7 min-w-40 flex-1 bg-transparent px-1.5 text-sm outline-none placeholder:text-ink-3"
            />
          </div>
          <p
            id={`${id}-email-help`}
            role={emailError ? "alert" : undefined}
            className={`mt-2 text-[13px] ${emailError ? "text-critical" : "text-ink-3"}`}
          >
            {emailError || "Press Enter to add more than one."}
          </p>
        </div>

        <Section title="Vulnerabilities" hint="Choose how serious a vulnerability has to be before it reaches you.">
          <div className="grid gap-2.5 sm:grid-cols-2">
            {severityOptions.map((option) => (
              <Choice
                key={option.value}
                type="radio"
                name={`${id}-severity`}
                {...option}
                swatch={statusStyles[option.value].bg}
                checked={rules.minSeverity === option.value}
                onChange={() => onRulesChange({ ...rules, minSeverity: option.value })}
              />
            ))}
          </div>
        </Section>

        <Section title="News" hint="Pick any, or none to hear about vulnerabilities only.">
          <div className="grid gap-2.5">
            {newsOptions.map(({ value, hint }) => (
              <Choice
                key={value}
                type="checkbox"
                name={`${id}-news`}
                label={newsLabels[value]}
                hint={hint}
                checked={rules.news.includes(value)}
                onChange={() =>
                  onRulesChange({
                    ...rules,
                    news: rules.news.includes(value)
                      ? rules.news.filter((kind) => kind !== value)
                      : [...rules.news, value],
                  })
                }
              />
            ))}
          </div>
        </Section>

        <Section title="When to send">
          <div className="grid gap-2.5 sm:grid-cols-2">
            {timingOptions.map((option) => (
              <Choice
                key={option.value}
                type="radio"
                name={`${id}-timing`}
                {...option}
                checked={rules.timing === option.value}
                onChange={() => onRulesChange({ ...rules, timing: option.value })}
              />
            ))}
          </div>
        </Section>
      </Panel>

      <div className="mt-6 flex justify-between gap-3">
        <button type="button" className={buttonClass("ghost")} onClick={onBack}>
          Back
        </button>
        <button type="submit" className={buttonClass()}>
          Create stack
        </button>
      </div>
    </form>
  );
}
