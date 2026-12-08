import { Fragment, type ReactNode } from 'react';

/**
 * Splits a string on `\n` (or literal `\\n`) and renders `<br />` between lines.
 * Useful for multi-line Thai copy stored in strings or JSON objects.
 */
export function renderMultiline(text: string): ReactNode {
  const lines = text.split(/\\n|\n/);
  if (lines.length === 1) {
    return text;
  }

  return lines.map((line, index) => (
    <Fragment key={index}>
      {index > 0 && <br />}
      {line}
    </Fragment>
  ));
}
