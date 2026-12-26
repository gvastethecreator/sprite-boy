export class ExpressionError extends Error {
  constructor(
    message: string,
    readonly position: number,
  ) {
    super(message);
    this.name = "ExpressionError";
  }
}

type Token = { text: string; position: number; type: "number" | "name" | "symbol" | "end" };
type Node =
  | { type: "value"; value: number }
  | { type: "variable"; name: string; position: number }
  | { type: "unary"; operator: string; operand: Node }
  | { type: "binary"; operator: string; left: Node; right: Node }
  | { type: "call"; name: string; args: Node[] };

const constants = { pi: Math.PI, e: Math.E };
const operatorPrecedence = new Map<string, number>([
  ["+", 1],
  ["-", 1],
  ["*", 2],
  ["/", 2],
  ["^", 4],
]);
const functions: Readonly<
  Record<string, { run: (...args: number[]) => number; min: number; max: number }>
> = {
  sin: { run: Math.sin, min: 1, max: 1 },
  cos: { run: Math.cos, min: 1, max: 1 },
  tan: { run: Math.tan, min: 1, max: 1 },
  sqrt: { run: Math.sqrt, min: 1, max: 1 },
  abs: { run: Math.abs, min: 1, max: 1 },
  log: { run: Math.log10, min: 1, max: 1 },
  ln: { run: Math.log, min: 1, max: 1 },
  exp: { run: Math.exp, min: 1, max: 1 },
  min: { run: Math.min, min: 1, max: Infinity },
  max: { run: Math.max, min: 1, max: Infinity },
};

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let position = 0;
  while (position < source.length) {
    const rest = source.slice(position);
    const blank = /^\s+/.exec(rest);
    if (blank) {
      position += blank[0].length;
      continue;
    }
    const number = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(rest);
    const name = /^[a-zA-Z_][a-zA-Z_0-9]*/.exec(rest);
    const type = number ? "number" : name ? "name" : "symbol";
    const text = number?.[0] ?? name?.[0] ?? rest[0]!;
    if (type === "symbol" && !"+-*/^%(),".includes(text))
      throw new ExpressionError("Unexpected character", position);
    tokens.push({ text, position, type });
    position += text.length;
    if (tokens.length > 1024) throw new ExpressionError("Expression is too long", position);
  }
  tokens.push({ text: "", position: source.length, type: "end" });
  return tokens;
}

export interface ParsedExpression {
  /** Variables referenced by the expression, including x. Constants and function names are omitted. */
  variables: readonly string[];
  evaluate(variables?: Readonly<Record<string, number>>): number;
}

/** Parse arithmetic without executing source text. Positions are zero-based UTF-16 offsets. */
export function parseExpression(source: string): ParsedExpression {
  const tokens = tokenize(source);
  let cursor = 0;
  const variables = new Set<string>();
  const peek = () => tokens[cursor]!;
  const take = () => tokens[cursor++]!;
  const accept = (text: string) => (peek().text === text ? (take(), true) : false);
  const expect = (text: string) => {
    if (!accept(text)) throw new ExpressionError(`Expected ${text}`, peek().position);
  };
  const parse = (min = 0, depth = 0): Node => {
    if (depth > 96) throw new ExpressionError("Expression is too deeply nested", peek().position);
    const token = take();
    let node: Node;
    if (token.type === "number") {
      const value = Number(token.text);
      if (!Number.isFinite(value))
        throw new ExpressionError("Number is out of range", token.position);
      node = { type: "value", value };
    } else if (token.text === "+" || token.text === "-") {
      node = { type: "unary", operator: token.text, operand: parse(3, depth + 1) };
    } else if (token.text === "(") {
      node = parse(0, depth + 1);
      expect(")");
    } else if (token.type === "name") {
      if (accept("(")) {
        if (!Object.hasOwn(functions, token.text))
          throw new ExpressionError("Unknown function", token.position);
        const fn = functions[token.text]!;
        const args: Node[] = [];
        if (!accept(")")) {
          do {
            args.push(parse(0, depth + 1));
          } while (accept(","));
          expect(")");
        }
        if (args.length < fn.min || args.length > fn.max)
          throw new ExpressionError("Wrong number of arguments", token.position);
        node = { type: "call", name: token.text, args };
      } else if (Object.hasOwn(constants, token.text)) {
        node = { type: "value", value: constants[token.text as keyof typeof constants] };
      } else {
        variables.add(token.text);
        node = { type: "variable", name: token.text, position: token.position };
      }
    } else throw new ExpressionError("Expected a number, variable, or expression", token.position);
    while (true) {
      const op = peek();
      if (op.text === "%" && min <= 5) {
        take();
        node = { type: "unary", operator: "%", operand: node };
        continue;
      }
      const precedence = operatorPrecedence.get(op.text);
      if (precedence === undefined || precedence < min) break;
      take();
      node = {
        type: "binary",
        operator: op.text,
        left: node,
        right: parse(precedence + (op.text === "^" ? 0 : 1), depth + 1),
      };
    }
    return node;
  };
  const tree = parse();
  if (peek().type !== "end") throw new ExpressionError("Unexpected token", peek().position);
  const run = (node: Node, values: Readonly<Record<string, number>>): number => {
    switch (node.type) {
      case "value":
        return node.value;
      case "variable": {
        if (!Object.hasOwn(values, node.name) || typeof values[node.name] !== "number")
          throw new ExpressionError(`Unknown variable ${node.name}`, node.position);
        return values[node.name]!;
      }
      case "unary": {
        const n = run(node.operand, values);
        return node.operator === "-" ? -n : node.operator === "%" ? n / 100 : n;
      }
      case "binary": {
        const a = run(node.left, values),
          b = run(node.right, values);
        switch (node.operator) {
          case "+":
            return a + b;
          case "-":
            return a - b;
          case "*":
            return a * b;
          case "/":
            return a / b;
          default:
            return a ** b;
        }
      }
      case "call":
        return functions[node.name]!.run(...node.args.map((arg) => run(arg, values)));
    }
  };
  return { variables: [...variables], evaluate: (values = {}) => run(tree, values) };
}

export function evaluateExpression(source: string, variables?: Readonly<Record<string, number>>) {
  return parseExpression(source).evaluate(variables);
}
