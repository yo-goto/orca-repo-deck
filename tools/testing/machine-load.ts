// Times measured while other work keeps the machine busy came out 2 to 6 times longer than on an idle one.
export const isBusy = (loadBefore: number, cpus: number): boolean => loadBefore > cpus / 2;
