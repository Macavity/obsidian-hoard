import { describe, expect, it } from 'vitest';
import { httpsOrEmpty } from './httpsUrl';

describe('httpsOrEmpty', () => {
    it('keeps https and drops everything else', () => {
        expect(httpsOrEmpty('https://a.test/x.jpg')).toBe('https://a.test/x.jpg');
        expect(httpsOrEmpty('http://a.test/x.jpg')).toBe('');
        expect(httpsOrEmpty('javascript:alert(1)')).toBe('');
        expect(httpsOrEmpty('not a url')).toBe('');
        expect(httpsOrEmpty(null)).toBe('');
        expect(httpsOrEmpty(undefined)).toBe('');
    });
});
