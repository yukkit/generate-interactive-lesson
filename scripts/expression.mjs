export function evaluateExpression(expression, variables = {}) {
  if (typeof expression !== "string" || expression.length > 200) throw new Error("Invalid mathematical expression");
  const tokens = expression.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|[a-zA-Z]+|[+*/^()-]/gi) ?? [];
  if (tokens.join("") !== expression.replace(/\s/g, "")) throw new Error("Unknown token in mathematical expression");
  const functions = { sin: Math.sin, cos: Math.cos, tan: Math.tan, sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp, log: Math.log };
  let cursor = 0;
  function expect(token) {
    if (tokens[cursor++] !== token) throw new Error("Unbalanced mathematical expression");
  }
  function finite(value) {
    if (!Number.isFinite(value)) throw new Error("Expression does not have a finite value");
    return value;
  }
  function term() {
    const token = tokens[cursor++];
    if (token === "-") return -expressionAt(3);
    if (token === "+") return expressionAt(3);
    if (token === "(") {
      const result = expressionAt(1);
      expect(")");
      return result;
    }
    if (!token) throw new Error("Incomplete mathematical expression");
    if (/^(?:\d|\.)/.test(token)) return Number(token);
    if (Object.hasOwn(functions, token)) {
      expect("(");
      const result = expressionAt(1);
      expect(")");
      return functions[token](result);
    }
    if (token === "pi") return Math.PI;
    if (Object.hasOwn(variables, token) && Number.isFinite(variables[token])) return variables[token];
    throw new Error("Unknown mathematical name");
  }
  function expressionAt(minimum) {
    let value = finite(term());
    const precedence = { "+": 1, "-": 1, "*": 2, "/": 2, "^": 3 };
    while (Object.hasOwn(precedence, tokens[cursor]) && precedence[tokens[cursor]] >= minimum) {
      const operation = tokens[cursor++];
      const right = expressionAt(precedence[operation] + (operation === "^" ? 0 : 1));
      if (operation === "+") value += right;
      else if (operation === "-") value -= right;
      else if (operation === "*") value *= right;
      else if (operation === "/") value /= right;
      else value **= right;
      finite(value);
    }
    return value;
  }
  const result = expressionAt(1);
  if (cursor !== tokens.length) throw new Error("Unexpected token in mathematical expression");
  return result;
}
