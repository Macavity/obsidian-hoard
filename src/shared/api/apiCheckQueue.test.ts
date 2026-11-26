import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiCheckQueue } from './apiCheckQueue';

afterEach(() => vi.useRealTimers());

describe('ApiCheckQueue', () => {
    it('resolves and rejects with the task and keeps going after a throw', async () => {
        const q = new ApiCheckQueue(1, 0);
        await expect(q.enqueue(() => Promise.reject(new Error('x')))).rejects.toThrow('x');
        await expect(q.enqueue(() => { throw new Error('sync'); })).rejects.toThrow('sync');
        await expect(q.enqueue(() => Promise.resolve(5))).resolves.toBe(5);
    });

    it('runs at most maxParallel tasks and spaces starts by gapMs', async () => {
        vi.useFakeTimers();
        const q = new ApiCheckQueue(2, 100);
        const starts: number[] = [];
        let running = 0;
        let peak = 0;
        const task = () => {
            starts.push(Date.now());
            running++;
            peak = Math.max(peak, running);
            return new Promise<void>((resolve) => setTimeout(() => { running--; resolve(); }, 500));
        };
        const all = Promise.all([q.enqueue(task), q.enqueue(task), q.enqueue(task)]);
        await vi.advanceTimersByTimeAsync(2000);
        await all;
        expect(peak).toBe(2);
        expect(starts).toHaveLength(3);
        expect(starts[1]! - starts[0]!).toBeGreaterThanOrEqual(100);
        expect(starts[2]! - starts[0]!).toBeGreaterThanOrEqual(500);
    });

    it('drops waiting tasks and takes no new ones once stopped', async () => {
        vi.useFakeTimers();
        const q = new ApiCheckQueue(1, 100);
        const ran: string[] = [];
        const task = (name: string) => () => { ran.push(name); return Promise.resolve(); };
        void q.enqueue(task('first'));
        void q.enqueue(task('waiting'));
        q.stop();
        void q.enqueue(task('late'));
        await vi.advanceTimersByTimeAsync(1000);
        expect(ran).toEqual(['first']);
    });
});
