import multilineUnion from './multiline-union.ts';
import noInlineParamType from './no-inline-param-type.ts';
import type { Rule } from './types.ts';

export default {
  meta: { name: 'local' },
  rules: { 'multiline-union': multilineUnion, 'no-inline-param-type': noInlineParamType },
} satisfies { readonly meta: { readonly name: string }; readonly rules: Readonly<Record<string, Rule>> };
