import { Fragment, type CSSProperties, type ReactNode } from 'react';

const SYMBOLS: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ',
  iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', omicron: 'ο', pi: 'π', rho: 'ρ',
  sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ',
  Psi: 'Ψ', Omega: 'Ω',
  times: '×', cdot: '·', div: '÷', pm: '±', mp: '∓', le: '≤', leq: '≤', ge: '≥', geq: '≥',
  ne: '≠', neq: '≠', approx: '≈', equiv: '≡', propto: '∝', infty: '∞', partial: '∂',
  nabla: '∇', sum: '∑', prod: '∏', int: '∫', oint: '∮', sqrt: '√', to: '→', rightarrow: '→',
  leftarrow: '←', Rightarrow: '⇒', Leftarrow: '⇐', leftrightarrow: '↔', in: '∈', notin: '∉',
  subset: '⊂', supset: '⊃', cup: '∪', cap: '∩', forall: '∀', exists: '∃', angle: '∠',
  ldots: '…', cdots: '⋯', dots: '…', quad: '\u2003', qquad: '\u2003\u2003',
};

const SPACING: Record<string, string> = { ',': '\u2009', ':': '\u2005', ';': '\u2004', '!': '', ' ': ' ' };

interface MathToken {
  kind: 'text' | 'symbol' | 'group' | 'frac' | 'sqrt' | 'sup' | 'sub' | 'space';
  text?: string;
  children?: MathToken[];
  denominator?: MathToken[];
  exponent?: MathToken[];
  base?: MathToken[];
}

function readCommand(source: string, start: number): { name: string; end: number } {
  let i = start;
  while (i < source.length && /[A-Za-z]/.test(source[i])) i += 1;
  if (i === start && i < source.length) return { name: source[i], end: i + 1 };
  return { name: source.slice(start, i), end: i };
}

function readGroup(source: string, start: number): { tokens: MathToken[]; end: number } {
  let i = start;
  while (i < source.length && source[i] === ' ') i += 1;
  if (source[i] !== '{') {
    return { tokens: parseMathTokens(source.slice(i, i + 1)), end: i + 1 };
  }
  let depth = 0;
  let close = i;
  for (; close < source.length; close += 1) {
    if (source[close] === '\\') {
      close += 1;
      continue;
    }
    if (source[close] === '{') depth += 1;
    else if (source[close] === '}') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  return { tokens: parseMathTokens(source.slice(i + 1, close)), end: close + 1 };
}

function parseMathTokens(source: string): MathToken[] {
  const tokens: MathToken[] = [];
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    if (ch === ' ') {
      i += 1;
      continue;
    }
    if (ch === '\\') {
      const { name, end } = readCommand(source, i + 1);
      i = end;
      if (name === 'frac' || name === 'dfrac' || name === 'tfrac') {
        const numerator = readGroup(source, i);
        const denominator = readGroup(source, numerator.end);
        i = denominator.end;
        tokens.push({ kind: 'frac', children: numerator.tokens, denominator: denominator.tokens });
        continue;
      }
      if (name === 'sqrt') {
        const group = readGroup(source, i);
        i = group.end;
        tokens.push({ kind: 'sqrt', children: group.tokens });
        continue;
      }
      if (name === 'text' || name === 'mathrm' || name === 'mathbf' || name === 'operatorname') {
        const group = readGroup(source, i);
        i = group.end;
        tokens.push({ kind: 'group', children: group.tokens });
        continue;
      }
      if (name in SPACING) {
        const space = SPACING[name];
        if (space) tokens.push({ kind: 'space', text: space });
        continue;
      }
      if (name in SYMBOLS) {
        tokens.push({ kind: 'symbol', text: SYMBOLS[name] });
        continue;
      }
      tokens.push({ kind: 'text', text: name });
      continue;
    }
    if (ch === '{') {
      const group = readGroup(source, i);
      i = group.end;
      tokens.push({ kind: 'group', children: group.tokens });
      continue;
    }
    if (ch === '^' || ch === '_') {
      const group = readGroup(source, i + 1);
      i = group.end;
      const base = tokens.pop();
      tokens.push({ kind: ch === '^' ? 'sup' : 'sub', base: base ? [base] : [], exponent: group.tokens });
      continue;
    }
    if (ch === '}') {
      i += 1;
      continue;
    }
    tokens.push({ kind: 'text', text: ch });
    i += 1;
  }
  return tokens;
}

const FRACTION_STYLE: CSSProperties = {
  display: 'inline-flex',
  flexDirection: 'column',
  alignItems: 'center',
  verticalAlign: 'middle',
  margin: '0 0.15em',
  lineHeight: 1.1,
};

const NUMERATOR_STYLE: CSSProperties = {
  display: 'block',
  padding: '0 0.2em',
  borderBottom: '1px solid currentColor',
};

const DENOMINATOR_STYLE: CSSProperties = {
  display: 'block',
  padding: '0 0.2em',
};

function renderTokens(tokens: MathToken[], keyPrefix = ''): ReactNode[] {
  return tokens.map((token, index) => {
    const key = `${keyPrefix}${index}`;
    switch (token.kind) {
      case 'text':
        return <Fragment key={key}>{token.text}</Fragment>;
      case 'symbol':
        return <span key={key} className="mord mathnormal">{token.text}</span>;
      case 'space':
        return <Fragment key={key}>{token.text}</Fragment>;
      case 'group':
        return <Fragment key={key}>{renderTokens(token.children ?? [], `${key}-`)}</Fragment>;
      case 'frac':
        return (
          <span key={key} className="mfrac" style={FRACTION_STYLE}>
            <span style={NUMERATOR_STYLE}>{renderTokens(token.children ?? [], `${key}n-`)}</span>
            <span style={DENOMINATOR_STYLE}>{renderTokens(token.denominator ?? [], `${key}d-`)}</span>
          </span>
        );
      case 'sqrt':
        return (
          <span key={key} className="msqrt">
            √<span style={{ borderTop: '1px solid currentColor', paddingLeft: '0.1em' }}>{renderTokens(token.children ?? [], `${key}-`)}</span>
          </span>
        );
      case 'sup':
        return (
          <span key={key}>
            {renderTokens(token.base ?? [], `${key}b-`)}
            <sup>{renderTokens(token.exponent ?? [], `${key}e-`)}</sup>
          </span>
        );
      case 'sub':
        return (
          <span key={key}>
            {renderTokens(token.base ?? [], `${key}b-`)}
            <sub>{renderTokens(token.exponent ?? [], `${key}e-`)}</sub>
          </span>
        );
    }
  });
}

export function MathExpression({ expression, display }: { expression: string; display: boolean }) {
  const tokens = parseMathTokens(expression.trim());
  const content = <span className="katex">{renderTokens(tokens)}</span>;
  if (display) {
    return (
      <span className="katex-display" data-math-display="">
        {content}
      </span>
    );
  }
  return content;
}
