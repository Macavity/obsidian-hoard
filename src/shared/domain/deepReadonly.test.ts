import { describe, expectTypeOf, it } from 'vitest';
import type { DeepReadonly } from './deepReadonly';

interface Settings { names: string[]; nested: { colors: Record<string, string> }; pick: (n: number) => string }

describe('DeepReadonly', () => {
    it('makes properties, nested records and lists read-only and keeps functions callable', () => {
        expectTypeOf<DeepReadonly<Settings>>().toEqualTypeOf<{
            readonly names: readonly string[];
            readonly nested: { readonly colors: { readonly [k: string]: string } };
            readonly pick: (n: number) => string;
        }>();
    });
});
