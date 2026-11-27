/** Runs tasks one after another, so each starts from the state the one before left; a failure is logged, the queue goes on. */
export class SerialQueue {
    private tail: Promise<void> = Promise.resolve();

    run(task: () => Promise<void>, failure: string): Promise<void> {
        const run = this.tail.then(task).catch((e: unknown) => console.error(failure, e));
        this.tail = run;
        return run;
    }
}
