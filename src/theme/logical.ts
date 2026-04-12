/**
 * Logical spacing helpers for RTL-safe layouts.
 * Uses marginStart/marginEnd and paddingStart/paddingEnd (React Native logical props).
 *
 * m = margin, p = padding
 * i = inline (horizontal), s = inline-start, e = inline-end
 * b = block (vertical), t = block-start (top), be = block-end (bottom)
 */

export const mi = (v: number) => ({ marginStart: v, marginEnd: v });
export const ms = (v: number) => ({ marginStart: v });
export const me = (v: number) => ({ marginEnd: v });

export const pi = (v: number) => ({ paddingStart: v, paddingEnd: v });
export const ps = (v: number) => ({ paddingStart: v });
export const pe = (v: number) => ({ paddingEnd: v });

export const mb = (v: number) => ({ marginTop: v, marginBottom: v });
export const mt = (v: number) => ({ marginTop: v });
export const mbe = (v: number) => ({ marginBottom: v });

export const pb = (v: number) => ({ paddingTop: v, paddingBottom: v });
export const pt = (v: number) => ({ paddingTop: v });
export const pbe = (v: number) => ({ paddingBottom: v });

export const mx = (horizontal: number, vertical: number) => ({
  marginStart: horizontal,
  marginEnd: horizontal,
  marginTop: vertical,
  marginBottom: vertical,
});

export const px = (horizontal: number, vertical: number) => ({
  paddingStart: horizontal,
  paddingEnd: horizontal,
  paddingTop: vertical,
  paddingBottom: vertical,
});
