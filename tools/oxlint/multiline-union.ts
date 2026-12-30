import type { AstNode, Rule, UnionType } from './types.ts';

const IGNORE = '// oxfmt-ignore';
const WHY = 'Why: ../.claude/rules/code-style.md';

const isUnion = (node: AstNode): node is UnionType =>
  node.type === 'TSUnionType' && 'types' in node && Array.isArray(node.types);

const rule: Rule = {
  meta: {
    type: 'layout',
    docs: { description: 'Write a union of object types one member per line, kept by oxfmt-ignore' },
  },
  create(context) {
    const lines = context.sourceCode.text.split('\n');
    return {
      TSTypeAliasDeclaration(node) {
        const union = node.typeAnnotation;
        if (!isUnion(union) || !union.types.some((t) => t.type === 'TSTypeLiteral')) return;
        const stmt = node.parent?.type === 'ExportNamedDeclaration' ? node.parent : node;
        const first = stmt.loc.start.line;
        const layout = union.types.every(
          (member, i) =>
            member.loc.start.line === first + 1 + i &&
            /^\s*\| /.test((lines[member.loc.start.line - 1] ?? '').slice(0, member.loc.start.column)),
        );
        if (!layout)
          context.report({
            node: union,
            message: `Put each member of this union on its own line, starting with \`| \`. ${WHY}`,
          });
        if (lines[first - 2]?.trim() !== IGNORE)
          context.report({
            node: stmt,
            message: `Put \`${IGNORE}\` on the line above, or oxfmt joins the members. ${WHY}`,
          });
      },
    };
  },
};

export default rule;
