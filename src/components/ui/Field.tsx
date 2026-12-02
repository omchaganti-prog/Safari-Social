"use client";

import { ChevronDown, CircleAlert } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/* ---- Shared field chrome --------------------------------------------------- */

interface FieldChromeProps {
  label: ReactNode;
  /** Hidden visually but still announced; use only when context is obvious. */
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  className?: string;
}

interface FieldIds {
  inputId: string;
  hintId?: string;
  errorId?: string;
  describedBy?: string;
}

function useFieldIds(id: string | undefined, hint: unknown, error: unknown): FieldIds {
  const generated = useId();
  const inputId = id ?? generated;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  return { inputId, hintId, errorId, describedBy };
}

function FieldFrame({
  label,
  hideLabel,
  hint,
  error,
  required,
  className,
  ids,
  children,
}: FieldChromeProps & { ids: FieldIds; children: ReactNode }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label
        htmlFor={ids.inputId}
        className={cn("text-sm font-semibold text-ink", hideLabel && "sr-only")}
      >
        {label}
        {required && (
          <span className="ml-0.5 text-danger-600" aria-hidden>
            *
          </span>
        )}
      </label>
      {children}
      {hint && (
        <p id={ids.hintId} className="text-sm text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p
          id={ids.errorId}
          className="flex items-start gap-1.5 text-sm font-medium text-danger-700"
        >
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}

const controlBase =
  "w-full rounded-md border bg-surface text-sm text-ink shadow-[inset_0_1px_1px_rgb(71_40_52/0.04)] " +
  "placeholder:text-ink-muted transition-colors " +
  "hover:border-plum-400 " +
  "focus-visible:border-teal-600 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus " +
  "disabled:cursor-not-allowed disabled:border-line disabled:bg-surface-muted disabled:text-ink-subtle disabled:hover:border-line";

function controlState(error: unknown) {
  return error
    ? "border-danger-600 hover:border-danger-700 focus-visible:outline-danger-600"
    : "border-line-strong";
}

/* ---- Text input ------------------------------------------------------------ */

export type TextFieldProps = FieldChromeProps &
  Omit<ComponentProps<"input">, "className">;

export function TextField({
  label,
  hideLabel,
  hint,
  error,
  required,
  className,
  id,
  ...inputProps
}: TextFieldProps) {
  const ids = useFieldIds(id, hint, error);
  return (
    <FieldFrame {...{ label, hideLabel, hint, error, required, className, ids }}>
      <input
        id={ids.inputId}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        className={cn(controlBase, controlState(error), "h-10 px-3")}
        {...inputProps}
      />
    </FieldFrame>
  );
}

/* ---- Multi-line text ------------------------------------------------------- */

export type TextAreaProps = FieldChromeProps &
  Omit<ComponentProps<"textarea">, "className">;

export function TextArea({
  label,
  hideLabel,
  hint,
  error,
  required,
  className,
  id,
  rows = 4,
  ...textareaProps
}: TextAreaProps) {
  const ids = useFieldIds(id, hint, error);
  return (
    <FieldFrame {...{ label, hideLabel, hint, error, required, className, ids }}>
      <textarea
        id={ids.inputId}
        rows={rows}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        className={cn(controlBase, controlState(error), "px-3 py-2 leading-relaxed")}
        {...textareaProps}
      />
    </FieldFrame>
  );
}

/* ---- Select (native, for reliable keyboard and mobile behaviour) ----------- */

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export type SelectProps = FieldChromeProps &
  Omit<ComponentProps<"select">, "className" | "children"> & {
    options: SelectOption[];
    /** Optional non-selectable first option, e.g. "Choose a location". */
    placeholder?: string;
    /** Extra classes for the select element itself (e.g. width). */
    controlClassName?: string;
  };

export function Select({
  label,
  hideLabel,
  hint,
  error,
  required,
  className,
  controlClassName,
  id,
  options,
  placeholder,
  ...selectProps
}: SelectProps) {
  const ids = useFieldIds(id, hint, error);
  return (
    <FieldFrame {...{ label, hideLabel, hint, error, required, className, ids }}>
      <div className="relative">
        <select
          id={ids.inputId}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={ids.describedBy}
          className={cn(
            controlBase,
            controlState(error),
            "h-10 cursor-pointer appearance-none pr-9 pl-3",
            controlClassName,
          )}
          {...selectProps}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((o) => (
            <option key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-muted"
        />
      </div>
    </FieldFrame>
  );
}
