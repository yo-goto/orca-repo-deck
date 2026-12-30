// oxlint does not export types for JS plugins, so these describe only what the local rules read.
export type Position = { readonly line: number; readonly column: number };

export type AstNode = {
  readonly type: string;
  readonly parent: AstNode | null;
  readonly loc: { readonly start: Position };
};

export type TypeAlias = AstNode & { readonly typeAnnotation: AstNode };
export type UnionType = AstNode & { readonly types: readonly AstNode[] };
export type FunctionNode = AstNode & { readonly params: readonly AstNode[] };
export type CallNode = AstNode & { readonly arguments: readonly AstNode[] };

export type Diagnostic = { readonly node: AstNode; readonly message: string };
export type Context = {
  readonly sourceCode: { readonly text: string };
  readonly report: (diagnostic: Diagnostic) => void;
};

export type Visitor = {
  readonly TSTypeAliasDeclaration?: (node: TypeAlias) => void;
  readonly TSTypeLiteral?: (node: AstNode) => void;
};

export type Rule = {
  readonly meta: {
    readonly type: 'layout' | 'suggestion';
    readonly docs: { readonly description: string };
  };
  readonly create: (context: Context) => Visitor;
};
