import { useMemo, type ReactNode } from 'react';

export type MathNode =
  | { type: 'text'; value: string; style: 'italic' | 'normal' | 'bold' }
  | { type: 'group'; children: MathNode[] }
  | { type: 'sup'; children: MathNode[] }
  | { type: 'sub'; children: MathNode[] }
  | { type: 'frac'; numerator: MathNode[]; denominator: MathNode[] }
  | { type: 'sqrt'; root?: string; children: MathNode[] }
  | { type: 'space' }
  | { type: 'linebreak' };

const MATH_SYMBOLS: Record<string, string> = {
  alpha: '\u03B1', beta: '\u03B2', gamma: '\u03B3', delta: '\u03B4', epsilon: '\u03B5',
  varepsilon: '\u03B5', zeta: '\u03B6', eta: '\u03B7', theta: '\u03B8', vartheta: '\u03D1',
  iota: '\u03B9', kappa: '\u03BA', lambda: '\u03BB', mu: '\u03BC', nu: '\u03BD', xi: '\u03BE',
  omicron: '\u03BF', pi: '\u03C0', rho: '\u03C1', sigma: '\u03C3', tau: '\u03C4',
  upsilon: '\u03C5', phi: '\u03C6', varphi: '\u03D5', chi: '\u03C7', psi: '\u03C8',
  omega: '\u03C9', Gamma: '\u0393', Delta: '\u0394', Theta: '\u0398', Lambda: '\u039B',
  Xi: '\u039E', Pi: '\u03A0', Sigma: '\u03A3', Phi: '\u03A6', Psi: '\u03A8', Omega: '\u03A9',
  times: '\u00D7', cdot: '\u00B7', div: '\u00F7', pm: '\u00B1', mp: '\u2213', le: '\u2264',
  leq: '\u2264', ge: '\u2265', geq: '\u2265', ne: '\u2260', neq: '\u2260', approx: '\u2248',
  equiv: '\u2261', sim: '\u223C', simeq: '\u2243', propto: '\u221D', infty: '\u221E',
  partial: '\u2202', nabla: '\u2207', sum: '\u2211', prod: '\u220F', int: '\u222B',
  oint: '\u222E', to: '\u2192', rightarrow: '\u2192', leftarrow: '\u2190', gets: '\u2190',
  leftrightarrow: '\u2194', Rightarrow: '\u21D2', Leftarrow: '\u21D0', leftrightarrows: '\u21C4',
  mapsto: '\u21A6', in: '\u2208', notin: '\u2209', subset: '\u2282', subseteq: '\u2286',
  supset: '\u2283', cup: '\u222A', cap: '\u2229', forall: '\u2200', exists: '\u2203',
  neg: '\u00AC', land: '\u2227', lor: '\u2228', oplus: '\u2295', otimes: '\u2297',
  cdots: '\u22EF', ldots: '\u2026', dots: '\u2026', mathbb: '', mathcal: '',
  langle: '\u27E8', rangle: '\u27E9', lceil: '\u2308', rceil: '\u2309', lfloor: '\u230A',
  rfloor: '\u230B', angle: '\u2220', perp: '\u22A5', parallel: '\u2225', mid: '|',
  lvert: '|', rvert: '|', vert: '|', Vert: '\u2016',
};

const MATH_FUNCTIONS = new Set([
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh',
  'tanh', 'log', 'ln', 'exp', 'lim', 'max', 'min', 'sup', 'inf', 'det', 'dim', 'deg', 'gcd',
  'mod', 'bmod', 'pmod', 'ker', 'hom', 'arg', 'Pr',
]);

const GREEK_LOWERCASE = new Set([
  'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'varepsilon', 'zeta', 'eta', 'theta',
  'vartheta', 'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi', 'pi', 'rho', 'sigma', 'tau',
  'upsilon', 'phi', 'varphi', 'chi', 'psi', 'omega',
]);

export function isMathOperator(ch: string): boolean {
  return '+-=<>/,;:!|'.includes(ch);
}

class MathParser {
  private index = 0;

  constructor(private readonly source: string) {}

  parse(): MathNode[] {
    return this.parseSequence(false);
  }

  private peek(): string | undefined {
    return this.source[this.index];
  }

  private skipSpaces(): void {
    while (this.index < this.source.length && /\s/.test(this.source[this.index])) this.index += 1;
  }

  private parseSequence(stopAtBrace: boolean): MathNode[] {
    const nodes: MathNode[] = [];
    while (this.index < this.source.length) {
      const ch = this.source[this.index];
      if (stopAtBrace && ch === '}') {
        this.index += 1;
        break;
      }
      if (ch === '^') {
        this.index += 1;
        nodes.push({ type: 'sup', children: this.parseArgument() });
        continue;
      }
      if (ch === '_') {
        this.index += 1;
        nodes.push({ type: 'sub', children: this.parseArgument() });
        continue;
      }
      if (ch === '{') {
        this.index += 1;
        nodes.push({ type: 'group', children: this.parseSequence(true) });
        continue;
      }
      if (ch === '}') {
        this.index += 1;
        continue;
      }
      if (ch === '\\') {
        nodes.push(...this.parseCommand());
        continue;
      }
      if (/\s/.test(ch) || ch === '&') {
        this.index += 1;
        continue;
      }
      if (isMathOperator(ch)) {
        nodes.push({ type: 'text', value: ch === '-' ? '\u2212' : ch, style: 'normal' });
        this.index += 1;
        continue;
      }
      if (/[A-Za-z]/.test(ch)) {
        let word = '';
        while (this.index < this.source.length && /[A-Za-z]/.test(this.source[this.index])) {
          word += this.source[this.index];
          this.index += 1;
        }
        nodes.push({ type: 'text', value: word, style: word.length === 1 ? 'italic' : 'normal' });
        continue;
      }
      nodes.push({ type: 'text', value: ch, style: 'normal' });
      this.index += 1;
    }
    return nodes;
  }

  private parseArgument(): MathNode[] {
    this.skipSpaces();
    const ch = this.peek();
    if (ch === undefined) return [];
    if (ch === '{') {
      this.index += 1;
      return this.parseSequence(true);
    }
    if (ch === '\\') return this.parseCommand();
    this.index += 1;
    if (/[A-Za-z]/.test(ch)) return [{ type: 'text', value: ch, style: 'italic' }];
    if (isMathOperator(ch)) return [{ type: 'text', value: ch === '-' ? '\u2212' : ch, style: 'normal' }];
    return [{ type: 'text', value: ch, style: 'normal' }];
  }

  private readRawGroup(): string {
    this.skipSpaces();
    if (this.peek() !== '{') return '';
    this.index += 1;
    let depth = 1;
    let value = '';
    while (this.index < this.source.length) {
      const ch = this.source[this.index];
      this.index += 1;
      if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) break;
      }
      if (depth > 0) value += ch;
    }
    return value;
  }

  private parseCommand(): MathNode[] {
    this.index += 1;
    if (this.index >= this.source.length) return [];
    const ch = this.source[this.index];
    if (!/[A-Za-z]/.test(ch)) {
      this.index += 1;
      if (ch === ',' || ch === ';' || ch === ':' || ch === ' ' || ch === '!') return [{ type: 'space' }];
      if (ch === '\\') return [{ type: 'linebreak' }];
      if (ch === '{' || ch === '}' || ch === '%' || ch === '$' || ch === '_' || ch === '&' || ch === '#') {
        return [{ type: 'text', value: ch, style: 'normal' }];
      }
      if (MATH_SYMBOLS[ch]) return [{ type: 'text', value: MATH_SYMBOLS[ch], style: 'normal' }];
      return [{ type: 'text', value: ch, style: 'normal' }];
    }

    let name = '';
    while (this.index < this.source.length && /[A-Za-z]/.test(this.source[this.index])) {
      name += this.source[this.index];
      this.index += 1;
    }

    if (name === 'frac' || name === 'dfrac' || name === 'tfrac') {
      const numerator = this.parseArgument();
      const denominator = this.parseArgument();
      return [{ type: 'frac', numerator, denominator }];
    }
    if (name === 'sqrt') {
      let root: string | undefined;
      this.skipSpaces();
      if (this.peek() === '[') {
        const close = this.source.indexOf(']', this.index + 1);
        if (close !== -1) {
          root = this.source.slice(this.index + 1, close);
          this.index = close + 1;
        }
      }
      const children = this.parseArgument();
      return [{ type: 'sqrt', root, children }];
    }
    if (name === 'text' || name === 'textrm' || name === 'mbox' || name === 'operatorname' || name === 'mathrm') {
      return [{ type: 'text', value: this.readRawGroup(), style: 'normal' }];
    }
    if (name === 'textbf' || name === 'mathbf' || name === 'boldsymbol') {
      return [{ type: 'text', value: this.readRawGroup(), style: 'bold' }];
    }
    if (name === 'mathit' || name === 'textit' || name === 'mathcal' || name === 'mathbb' || name === 'mathsf' || name === 'mathtt') {
      return [{ type: 'text', value: this.readRawGroup(), style: 'italic' }];
    }
    if (name === 'left' || name === 'right' || name === 'big' || name === 'Big' || name === 'bigg' || name === 'Bigg') {
      this.skipSpaces();
      const delimiter = this.peek();
      if (delimiter === undefined) return [];
      if (delimiter === '\\') {
        const nested = this.parseCommand();
        return nested;
      }
      this.index += 1;
      if (delimiter === '.') return [];
      return [{ type: 'text', value: delimiter, style: 'normal' }];
    }
    if (name === 'begin' || name === 'end') {
      this.readRawGroup();
      return [];
    }
    if (name === 'quad' || name === 'qquad' || name === 'enspace' || name === 'thinspace') {
      return [{ type: 'space' }, ...(name === 'qquad' ? [{ type: 'space' as const }] : [])];
    }
    if (name === 'displaystyle' || name === 'limits' || name === 'nolimits') return [];
    if (MATH_FUNCTIONS.has(name)) return [{ type: 'text', value: name, style: 'normal' }];
    const symbol = MATH_SYMBOLS[name];
    if (symbol !== undefined) {
      return [{ type: 'text', value: symbol, style: GREEK_LOWERCASE.has(name) ? 'italic' : 'normal' }];
    }
    return [{ type: 'text', value: name, style: 'normal' }];
  }
}

export function parseMathExpression(tex: string): MathNode[] {
  return new MathParser(tex).parse();
}

function renderNodes(nodes: MathNode[], keyPrefix: string): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    switch (node.type) {
      case 'text': {
        const className =
          node.style === 'italic'
            ? 'md-math-var'
            : node.style === 'bold'
              ? 'md-math-bold'
              : 'md-math-text';
        return (
          <span key={key} className={className}>
            {node.value}
          </span>
        );
      }
      case 'group':
        return <span key={key}>{renderNodes(node.children, key)}</span>;
      case 'sup':
        return <sup key={key}>{renderNodes(node.children, key)}</sup>;
      case 'sub':
        return <sub key={key}>{renderNodes(node.children, key)}</sub>;
      case 'frac':
        return (
          <span key={key} className="md-math-frac">
            <span className="md-math-frac-num">{renderNodes(node.numerator, `${key}-num`)}</span>
            <span className="md-math-frac-den">{renderNodes(node.denominator, `${key}-den`)}</span>
          </span>
        );
      case 'sqrt':
        return (
          <span key={key} className="md-math-sqrt">
            {node.root ? <span className="md-math-root">{node.root}</span> : null}
            <span className="md-math-sqrt-sign">{'\u221A'}</span>
            <span className="md-math-sqrt-body">{renderNodes(node.children, key)}</span>
          </span>
        );
      case 'space':
        return (
          <span key={key} className="md-math-space">
            {' '}
          </span>
        );
      case 'linebreak':
        return <br key={key} />;
      default:
        return null;
    }
  });
}

export function MathExpression({ tex, display = false }: { tex: string; display?: boolean }): ReactNode {
  const nodes = useMemo(() => parseMathExpression(tex), [tex]);
  return (
    <span
      className={display ? 'md-math md-math--display' : 'md-math'}
      role="math"
      aria-label={tex}
      title={tex}
    >
      {renderNodes(nodes, 'm')}
    </span>
  );
}
