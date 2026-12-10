import * as common from './common';
import * as dependencies from './dependencies';

export type FloatArray = Float64Array<ArrayBufferLike>;

type MathJsValue = number | FloatArray;
type MathJsResult = boolean | MathJsValue;
type MathJsFunction = (...args: MathJsValue[]) => MathJsValue;
export type ExpressionScope = Record<string, MathJsValue>;

class MathError extends Error {
  constructor(
    public readonly expression: string,
    public readonly message: string
  ) {
    super(`${common.formatMessage(common.formatError(message), false)} in '${expression}'`);

    this.name = 'MathError';
  }
}

interface CompiledExpression {
  evaluate: (scope: ExpressionScope) => MathJsResult;
}

interface MathJsNode {
  toString: (options?: { implicit?: 'hide' | 'show'; parenthesis?: 'all' | 'auto' | 'keep' }) => string;
}

interface MathJsLike {
  import: (object: Record<string, MathJsFunction>, options?: { override?: boolean }) => void;
  compile: (expression: string) => CompiledExpression;
  parse: (expression: string) => MathJsNode;
}

const ELEMENTWISE_REGEX = /\.([*/^])/g;
// Note #1: we match numbers as well as identifiers so that the exponent of a number in scientific notation (e.g., e3 in
//          2e3 or 2.e3) is not mistaken for an identifier while still allowing for implicit multiplication (e.g., 2x or
//          2e). A number is matched the way Math.js tokenises it (see parse.js in Math.js), i.e. either some digits
//          followed by an optional decimal mark (a "." that is not the start of an element-wise operator, i.e. ".*",
//          "./", or ".^") and some optional digits, or a decimal mark followed by some digits, with an optional
//          exponent in both cases.
// Note #2: an identifier starts with a letter and is followed by letters and/or digits where a letter is what Math.js
//          considers to be a letter (see parse.isAlpha() in Math.js), i.e. a Latin letter, an underscore, a dollar
//          sign, a Latin-1 Supplement or Latin Extended letter (U+00C0 to U+02AF), a Greek or Coptic letter (U+0370 to
//          U+03FF), a letterlike symbol (U+2100 to U+214F), or a mathematical alphanumeric symbol (U+1D400 to U+1D7FF,
//          i.e. a surrogate pair, since we don't use the u flag).

const NUMBER_OR_IDENTIFIER_REGEX =
  /((?:\d+(?:\.(?![*/^]))?\d*|\.\d+)(?:[eE][+-]?\d+)?)|((?:[A-Za-z_$\u00C0-\u02AF\u0370-\u03FF\u2100-\u214F]|\uD835[\uDC00-\uDFFF])(?:[A-Za-z0-9_$\u00C0-\u02AF\u0370-\u03FF\u2100-\u214F]|\uD835[\uDC00-\uDFFF])*)/g;

// A helper function to retrieve the identifiers (i.e. variables, functions, and constants) used in an expression.

export const expressionIdentifiers = (expression: string): string[] => {
  const res: string[] = [];

  for (const match of expression.matchAll(NUMBER_OR_IDENTIFIER_REGEX)) {
    if (match[2]) {
      res.push(match[2]);
    }
  }

  return res;
};

// The functions and constants that can be used in an expression.

const ALLOWED_FUNCTIONS = new Set([
  // Note #1: this list must be kept in sync with the functions imported into Math.js in sharedMathJs(), as well as some
  //          constants.
  // Note #2: all these functions are element-wise (e.g., min() and max() take two arguments rather than reduce an
  //          array), which the interactive view relies on to evaluate a trace at the points of some external data
  //          rather than at the VOI values of our simulation (see externalDataSamples()). So, a function that works on
  //          a whole array (e.g., sum() or mean()) must not be added without revisiting that.

  'add',
  'subtract',
  'multiply',
  'divide',
  'pow',
  'mod',
  'unaryMinus',
  'sqrt',
  'abs',
  'exp',
  'log',
  'log10',
  'ceil',
  'floor',
  'min',
  'max',
  'sin',
  'cos',
  'tan',
  'sec',
  'csc',
  'cot',
  'sinh',
  'cosh',
  'tanh',
  'sech',
  'csch',
  'coth',
  'asin',
  'acos',
  'atan',
  'asec',
  'acsc',
  'acot',
  'asinh',
  'acosh',
  'atanh',
  'asech',
  'acsch',
  'acoth',
  'true',
  'false',
  'e',
  'pi'
]);

// A helper function to determine whether a name is reserved, i.e. whether it is the name of a function or constant that
// can be used in an expression.
// Note: a data ID must not be a reserved name since it would otherwise shadow the corresponding function or constant
//       when evaluating an expression (i.e. Math.js looks up a name in the scope first). It also means that the
//       identifiers of an expression that are not reserved names are those of the data that it uses (see
//       validateUiJson() in locUiJsonApi.ts and runSimulation() in SimulationExperimentInteractiveView.vue).

export const isReservedName = (name: string): boolean => {
  return ALLOWED_FUNCTIONS.has(name);
};

// Our Math.js instance.
// Note: creating a Math.js instance is expensive, so we create it once and share it between all our Float64ArrayMath
//       objects. Also, we create it lazily since Math.js is loaded asynchronously (see dependencies.ts).

let mathJs: MathJsLike | null = null;

const sharedMathJs = (): MathJsLike => {
  if (mathJs) {
    return mathJs;
  }

  // Note: we only keep track of our Math.js instance once it has been fully set up.

  const res: MathJsLike = dependencies._mathJs.create(dependencies._mathJs.all, {});

  res.import(
    // Note: everything is inlined to keep call sites monomorphic and let V8 emit optimal machine code.

    {
      // Core arithmetic operators.

      add: (a: MathJsValue, b: MathJsValue): MathJsValue => {
        if (typeof a === 'number') {
          if (typeof b === 'number') {
            return a + b;
          }

          const len = b.length;
          const res = new Float64Array(len);

          for (let i = 0; i < len; ++i) {
            res[i] = a + (b[i] as number);
          }

          return res;
        }

        const len = a.length;
        const res = new Float64Array(len);

        if (typeof b === 'number') {
          for (let i = 0; i < len; ++i) {
            res[i] = (a[i] as number) + b;
          }
        } else {
          for (let i = 0; i < len; ++i) {
            res[i] = (a[i] as number) + (b[i] as number);
          }
        }

        return res;
      },

      subtract: (a: MathJsValue, b: MathJsValue): MathJsValue => {
        if (typeof a === 'number') {
          if (typeof b === 'number') {
            return a - b;
          }

          const len = b.length;
          const res = new Float64Array(len);

          for (let i = 0; i < len; ++i) {
            res[i] = a - (b[i] as number);
          }

          return res;
        }

        const len = a.length;
        const res = new Float64Array(len);

        if (typeof b === 'number') {
          for (let i = 0; i < len; ++i) {
            res[i] = (a[i] as number) - b;
          }
        } else {
          for (let i = 0; i < len; ++i) {
            res[i] = (a[i] as number) - (b[i] as number);
          }
        }

        return res;
      },

      multiply: (a: MathJsValue, b: MathJsValue): MathJsValue => {
        if (typeof a === 'number') {
          if (typeof b === 'number') {
            return a * b;
          }

          const len = b.length;
          const res = new Float64Array(len);

          for (let i = 0; i < len; ++i) {
            res[i] = a * (b[i] as number);
          }

          return res;
        }
        const len = a.length;
        const res = new Float64Array(len);

        if (typeof b === 'number') {
          for (let i = 0; i < len; ++i) {
            res[i] = (a[i] as number) * b;
          }
        } else {
          for (let i = 0; i < len; ++i) {
            res[i] = (a[i] as number) * (b[i] as number);
          }
        }

        return res;
      },

      divide: (a: MathJsValue, b: MathJsValue): MathJsValue => {
        if (typeof a === 'number') {
          if (typeof b === 'number') {
            return a / b;
          }

          const len = b.length;
          const res = new Float64Array(len);

          for (let i = 0; i < len; ++i) {
            res[i] = a / (b[i] as number);
          }

          return res;
        }

        const len = a.length;
        const res = new Float64Array(len);

        if (typeof b === 'number') {
          for (let i = 0; i < len; ++i) {
            res[i] = (a[i] as number) / b;
          }
        } else {
          for (let i = 0; i < len; ++i) {
            res[i] = (a[i] as number) / (b[i] as number);
          }
        }

        return res;
      },

      pow: (a: MathJsValue, b: MathJsValue): MathJsValue => {
        if (typeof a === 'number') {
          if (typeof b === 'number') {
            return a ** b;
          }

          const len = b.length;
          const res = new Float64Array(len);

          for (let i = 0; i < len; ++i) {
            res[i] = a ** (b[i] as number);
          }

          return res;
        }

        const len = a.length;
        const res = new Float64Array(len);

        if (typeof b === 'number') {
          for (let i = 0; i < len; ++i) {
            res[i] = (a[i] as number) ** b;
          }
        } else {
          for (let i = 0; i < len; ++i) {
            res[i] = (a[i] as number) ** (b[i] as number);
          }
        }
        return res;
      },

      mod: (a: MathJsValue, b: MathJsValue): MathJsValue => {
        if (typeof a === 'number') {
          if (typeof b === 'number') {
            return a % b;
          }

          const len = b.length;
          const res = new Float64Array(len);

          for (let i = 0; i < len; ++i) {
            res[i] = a % (b[i] as number);
          }

          return res;
        }

        const len = a.length;
        const res = new Float64Array(len);

        if (typeof b === 'number') {
          for (let i = 0; i < len; ++i) {
            res[i] = (a[i] as number) % b;
          }
        } else {
          for (let i = 0; i < len; ++i) {
            res[i] = (a[i] as number) % (b[i] as number);
          }
        }

        return res;
      },

      unaryMinus: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return -x;
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = -(x[i] as number);
        }

        return res;
      },

      // Math functions.

      sqrt: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.sqrt(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.sqrt(x[i] as number);
        }

        return res;
      },

      abs: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.abs(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.abs(x[i] as number);
        }

        return res;
      },

      exp: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.exp(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.exp(x[i] as number);
        }

        return res;
      },

      log: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.log(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.log(x[i] as number);
        }

        return res;
      },

      log10: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.log10(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.log10(x[i] as number);
        }

        return res;
      },

      ceil: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.ceil(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.ceil(x[i] as number);
        }

        return res;
      },

      floor: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.floor(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.floor(x[i] as number);
        }

        return res;
      },

      min: (a: MathJsValue, b: MathJsValue): MathJsValue => {
        if (typeof a === 'number') {
          if (typeof b === 'number') {
            return Math.min(a, b);
          }

          const len = b.length;
          const res = new Float64Array(len);

          for (let i = 0; i < len; ++i) {
            res[i] = Math.min(a, b[i] as number);
          }

          return res;
        }

        const len = a.length;
        const res = new Float64Array(len);

        if (typeof b === 'number') {
          for (let i = 0; i < len; ++i) {
            res[i] = Math.min(a[i] as number, b);
          }
        } else {
          for (let i = 0; i < len; ++i) {
            res[i] = Math.min(a[i] as number, b[i] as number);
          }
        }

        return res;
      },

      max: (a: MathJsValue, b: MathJsValue): MathJsValue => {
        if (typeof a === 'number') {
          if (typeof b === 'number') {
            return Math.max(a, b);
          }

          const len = b.length;
          const res = new Float64Array(len);

          for (let i = 0; i < len; ++i) {
            res[i] = Math.max(a, b[i] as number);
          }

          return res;
        }

        const len = a.length;
        const res = new Float64Array(len);

        if (typeof b === 'number') {
          for (let i = 0; i < len; ++i) {
            res[i] = Math.max(a[i] as number, b);
          }
        } else {
          for (let i = 0; i < len; ++i) {
            res[i] = Math.max(a[i] as number, b[i] as number);
          }
        }

        return res;
      },

      // Trigonometric functions.

      sin: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.sin(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.sin(x[i] as number);
        }

        return res;
      },

      cos: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.cos(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.cos(x[i] as number);
        }

        return res;
      },

      tan: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.tan(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.tan(x[i] as number);
        }

        return res;
      },

      sec: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return 1 / Math.cos(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = 1 / Math.cos(x[i] as number);
        }

        return res;
      },

      csc: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return 1 / Math.sin(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = 1 / Math.sin(x[i] as number);
        }

        return res;
      },

      cot: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return 1 / Math.tan(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = 1 / Math.tan(x[i] as number);
        }

        return res;
      },

      sinh: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.sinh(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.sinh(x[i] as number);
        }

        return res;
      },

      cosh: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.cosh(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.cosh(x[i] as number);
        }

        return res;
      },

      tanh: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.tanh(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.tanh(x[i] as number);
        }

        return res;
      },

      sech: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return 1 / Math.cosh(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = 1 / Math.cosh(x[i] as number);
        }

        return res;
      },

      csch: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return 1 / Math.sinh(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = 1 / Math.sinh(x[i] as number);
        }

        return res;
      },

      coth: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return 1 / Math.tanh(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = 1 / Math.tanh(x[i] as number);
        }

        return res;
      },

      asin: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.asin(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.asin(x[i] as number);
        }

        return res;
      },

      acos: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.acos(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.acos(x[i] as number);
        }

        return res;
      },

      atan: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.atan(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.atan(x[i] as number);
        }

        return res;
      },

      asec: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.acos(1 / x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.acos(1 / (x[i] as number));
        }

        return res;
      },

      acsc: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.asin(1 / x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.asin(1 / (x[i] as number));
        }

        return res;
      },

      acot: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.atan(1 / x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.atan(1 / (x[i] as number));
        }

        return res;
      },

      asinh: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.asinh(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.asinh(x[i] as number);
        }

        return res;
      },

      acosh: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.acosh(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.acosh(x[i] as number);
        }

        return res;
      },

      atanh: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.atanh(x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.atanh(x[i] as number);
        }

        return res;
      },

      asech: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.acosh(1 / x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.acosh(1 / (x[i] as number));
        }

        return res;
      },

      acsch: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.asinh(1 / x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.asinh(1 / (x[i] as number));
        }

        return res;
      },

      acoth: (x: MathJsValue): MathJsValue => {
        if (typeof x === 'number') {
          return Math.atanh(1 / x);
        }

        const len = x.length;
        const res = new Float64Array(len);

        for (let i = 0; i < len; ++i) {
          res[i] = Math.atanh(1 / (x[i] as number));
        }

        return res;
      }
    },
    { override: true }
  );

  mathJs = res;

  return res;
};

// A helper function to get the canonical form of an expression, so that expressions that are written differently but
// mean the same thing (e.g., "2*t", "2 * t", "2t", and "(2*t)") can be recognised as such.
// Note #1: we parse the expression and turn it back into a string, which normalises spacing, implicit multiplications,
//          unneeded parentheses, numbers in scientific notation, and element-wise operators (which behave like their
//          normal counterparts, see Float64ArrayMath.normaliseExpression()), but not equivalent forms that need some
//          algebra (e.g., "t*2" and "2*t").
// Note #2: an expression that cannot be parsed is only trimmed. However, if Math.js is not available yet (since it is
//          loaded asynchronously, see sharedMathJs()), then we don't cache the trimmed expression since it would
//          otherwise remain our canonical form of that expression even once Math.js has become available.
// Note #3: we cache the canonical form of the most recently used expressions only (i.e. we use a least recently used
//          cache), so that our cache doesn't keep growing during a session (e.g., as the X and Y values of some plots
//          get edited in the settings dialog or as different files get opened).

const MAXIMUM_NUMBER_OF_CANONICAL_EXPRESSIONS = 256;

const canonicalExpressions = new Map<string, string>();

export const canonicalExpression = (expression: string): string => {
  let res = canonicalExpressions.get(expression);

  if (res !== undefined) {
    // Move the expression to the end of our cache, i.e. make it our most recently used expression.

    canonicalExpressions.delete(expression);
    canonicalExpressions.set(expression, res);
  } else {
    let math: MathJsLike;

    try {
      math = sharedMathJs();
    } catch {
      return expression.trim();
    }

    try {
      res = math.parse(expression.replace(ELEMENTWISE_REGEX, '$1')).toString({ implicit: 'show', parenthesis: 'auto' });
    } catch {
      res = expression.trim();
    }

    canonicalExpressions.set(expression, res);

    // Remove our least recently used expression (i.e. the first one in our cache), if our cache has become too big.

    if (canonicalExpressions.size > MAXIMUM_NUMBER_OF_CANONICAL_EXPRESSIONS) {
      canonicalExpressions.delete(canonicalExpressions.keys().next().value as string);
    }
  }

  return res;
};

export class Float64ArrayMath {
  private readonly math = sharedMathJs();
  private readonly compiledExpressions = new Map<string, CompiledExpression>();
  private readonly identifiersCache = new Map<string, string[]>();

  // Reset both the compiled expressions and the token validation cache.

  resetCompiledExpressions(): void {
    this.compiledExpressions.clear();
    this.identifiersCache.clear();
  }

  // A method to compile expressions, normalising element-wise operators so that `.*`, `./`, and `.^` behave like `*`,
  // `/`, and `^`.

  private normaliseExpression(expression: string): string {
    return expression.replace(ELEMENTWISE_REGEX, '$1');
  }

  compile(expression: string): CompiledExpression {
    const normalisedExpression = this.normaliseExpression(expression);

    let res = this.compiledExpressions.get(normalisedExpression);

    if (!res) {
      res = this.math.compile(normalisedExpression);

      this.compiledExpressions.set(normalisedExpression, res);
    }

    return res;
  }

  // A method to evaluate expressions with a scope, using the cached compiled expressions.
  // Note: this can return a boolean (when we want to determine whether an input widget is to be shown/hidden), but to
  //       keep the implementation of the math functions as simple as possible, booleans are not part of MathJsValue
  //       (which is used for function arguments and scopes), but are included in the dedicated MathJsResult type which
  //       is used for expression results.

  evaluate(expression: string, scope: ExpressionScope): MathJsResult {
    // Make sure that the expression only uses functions and constants that we allow and variables from the given scope.
    // Note: we cache the (unique) identifiers of an expression since retrieving them is costly, but we check them
    //       against the given scope every time. Indeed, the same expression may be evaluated with different scopes
    //       (e.g., a plot expression and a VOI expression), and an identifier that is not in the given scope would
    //       otherwise resolve to one of Math.js's own functions (e.g., createUnit(), which would modify the Math.js
    //       instance that is shared by all our Float64ArrayMath objects).

    const normalisedExpression = this.normaliseExpression(expression);
    let identifiers = this.identifiersCache.get(normalisedExpression);

    if (!identifiers) {
      identifiers = [...new Set(expressionIdentifiers(expression))];

      this.identifiersCache.set(normalisedExpression, identifiers);
    }

    for (const identifier of identifiers) {
      if (!ALLOWED_FUNCTIONS.has(identifier) && !Object.hasOwn(scope, identifier)) {
        throw new MathError(expression, `Unknown symbol ${identifier}.`);
      }
    }

    return this.compile(expression).evaluate(scope);
  }
}
