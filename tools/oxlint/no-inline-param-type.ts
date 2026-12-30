import type { AstNode, CallNode, FunctionNode, Rule } from './types.ts';

const FUNCTIONS = new Set(['ArrowFunctionExpression', 'FunctionDeclaration', 'FunctionExpression']);

const isFunction = (node: AstNode): node is FunctionNode =>
  FUNCTIONS.has(node.type) && 'params' in node && Array.isArray(node.params);

const isCall = (node: AstNode): node is CallNode =>
  (node.type === 'CallExpression' || node.type === 'NewExpression') &&
  'arguments' in node &&
  Array.isArray(node.arguments);

const isCallback = (fn: FunctionNode): boolean =>
  fn.parent !== null && isCall(fn.parent) && fn.parent.arguments.includes(fn);

// The function whose parameter type has `node` as its outermost object type, if any.
const paramOwner = (node: AstNode): FunctionNode | undefined => {
  let child = node;
  for (let n = node.parent; n !== null; child = n, n = n.parent) {
    if (n.type === 'TSTypeLiteral') return undefined;
    if (isFunction(n)) return n.params.includes(child) ? n : undefined;
  }
  return undefined;
};

const rule: Rule = {
  meta: {
    type: 'suggestion',
    docs: { description: 'Name the object types of function parameters with a type alias' },
  },
  create(context) {
    return {
      TSTypeLiteral(node) {
        const fn = paramOwner(node);
        if (fn === undefined || isCallback(fn)) return;
        context.report({
          node,
          message: 'Name this parameter type with a type alias. Why: ../.claude/rules/code-style.md',
        });
      },
    };
  },
};

export default rule;
