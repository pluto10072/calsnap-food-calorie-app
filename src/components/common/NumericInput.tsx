import React, { forwardRef, useRef, useState } from 'react';

export interface NumericInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: number;
  onValueChange: (next: number) => void;
  allowDecimal?: boolean;
  min?: number;
  max?: number;
  fallbackOnEmpty?: number;
  commitOnChange?: boolean;
}

function normalizeFullWidthChars(raw: string, allowDecimal: boolean): string {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    // Full-width digits '０' (0xFF10) .. '９' (0xFF19)
    if (code >= 0xff10 && code <= 0xff19) {
      out += String.fromCharCode(code - 0xfee0);
    } else if (allowDecimal && (raw[i] === '．' || raw[i] === '。')) {
      out += '.';
    } else {
      out += raw[i];
    }
  }
  return out;
}

/**
 * Sanitizes a raw numeric text draft:
 * - Strips invalid characters (keeps ASCII digits and at most one '.' when allowDecimal is true)
 * - Strips redundant leading zeros ("05" -> "5", "0180" -> "180", "00" -> "0", "00.5" -> "0.5")
 * - Preserves "", "0", "0.", "0.5", and "." while actively editing
 */
export function sanitizeNumericDraft(raw: string, allowDecimal: boolean): string {
  const normalized = normalizeFullWidthChars(raw, allowDecimal);

  let cleaned = '';
  let seenDot = false;
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (ch >= '0' && ch <= '9') {
      cleaned += ch;
    } else if (allowDecimal && ch === '.' && !seenDot) {
      cleaned += '.';
      seenDot = true;
    }
  }

  if (cleaned === '') {
    return '';
  }

  if (allowDecimal && seenDot) {
    const dotIdx = cleaned.indexOf('.');
    const intPart = cleaned.slice(0, dotIdx);
    const fracPart = cleaned.slice(dotIdx + 1);
    const normalizedInt = intPart === '' ? '' : intPart.replace(/^0+(?=\d)/, '');
    return `${normalizedInt}.${fracPart}`;
  }

  return cleaned.replace(/^0+(?=\d)/, '');
}

function formatNumber(value: number): string {
  return Number.isFinite(value) ? String(value) : '';
}

function clampValue(num: number, min?: number, max?: number): number {
  let result = num;
  if (min !== undefined && Number.isFinite(min)) {
    result = Math.max(min, result);
  }
  if (max !== undefined && Number.isFinite(max)) {
    result = Math.min(max, result);
  }
  return result;
}

export const NumericInput = forwardRef<HTMLInputElement, NumericInputProps>(
  function NumericInput(
    {
      value,
      onValueChange,
      allowDecimal = false,
      min,
      max,
      fallbackOnEmpty,
      commitOnChange = true,
      onFocus,
      onBlur,
      ...rest
    },
    ref
  ) {
    const [isFocused, setIsFocused] = useState(false);
    const [draft, setDraft] = useState<string>(() => formatNumber(value));
    const focusValueRef = useRef<number>(
      Number.isFinite(value) ? value : (fallbackOnEmpty ?? min ?? 0)
    );

    const displayedValue = isFocused ? draft : formatNumber(value);

    const handleFocus: React.FocusEventHandler<HTMLInputElement> = (e) => {
      const safeInitial = Number.isFinite(value)
        ? value
        : (fallbackOnEmpty ?? min ?? 0);
      focusValueRef.current = safeInitial;
      setDraft(formatNumber(value));
      setIsFocused(true);
      onFocus?.(e);
    };

    const handleChange: React.ChangeEventHandler<HTMLInputElement> = (e) => {
      const nextDraft = sanitizeNumericDraft(e.target.value, allowDecimal);
      setDraft(nextDraft);

      if (commitOnChange && nextDraft !== '' && nextDraft !== '.') {
        const parsed = Number(nextDraft);
        if (Number.isFinite(parsed)) {
          onValueChange(parsed);
        }
      }
    };

    const handleBlur: React.FocusEventHandler<HTMLInputElement> = (e) => {
      setIsFocused(false);

      const isBlank = draft === '' || draft === '.';
      const fallback =
        fallbackOnEmpty !== undefined
          ? fallbackOnEmpty
          : Number.isFinite(focusValueRef.current)
            ? focusValueRef.current
            : (min ?? 0);

      let resolved: number;
      if (isBlank) {
        resolved = fallback;
      } else {
        const parsed = Number(draft);
        resolved = Number.isFinite(parsed) ? parsed : fallback;
      }

      const clamped = clampValue(resolved, min, max);
      setDraft(formatNumber(clamped));

      if (!commitOnChange || isBlank || clamped !== value) {
        onValueChange(clamped);
      }

      onBlur?.(e);
    };

    return (
      <input
        ref={ref}
        type="text"
        inputMode={allowDecimal ? 'decimal' : 'numeric'}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        {...rest}
        value={displayedValue}
        onFocus={handleFocus}
        onChange={handleChange}
        onBlur={handleBlur}
      />
    );
  }
);

export default NumericInput;
