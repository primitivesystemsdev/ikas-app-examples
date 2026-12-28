import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { readJobResult, readJobStatusChecked, requestJobChecked } from './first-job/client.mjs';
import { basketsFor } from './pairs.mts';

const line = (id: string, name: string, quantity = 1) => ({
  id,
  quantity,
  variant: { id: name, name },
});

const response = (id: string, ...orderLineItems: ReturnType<typeof line>[]) => ({
  isSuccess: true,
  data: { listOrder: { data: [{ id, orderLineItems }] } },
});

// A duplicate line and multiple units must still count as one order.
const baskets = basketsFor(
  ['one', 'two', 'three'],
  [
    response('one', line('1', 'cup', 3), line('2', 'tea'), line('3', 'cup')),
    response('two', line('4', 'tea'), line('5', 'cup')),
    response('three', line('6', 'cup'), line('7', 'coffee')),
  ],
);

const mode = process.argv[2];
if (process.argv.length !== 3 || (mode !== 'save' && mode !== 'read' && mode !== 'work')) throw new Error('Choose save, read or work.');

const id = 'pairs-demo';
const bytes = new TextEncoder().encode(JSON.stringify(baskets));
if (mode === 'work') {
  const worker = join(import.meta.dirname, 'first-job', 'worker.mjs');
  const pickup = spawnSync(process.execPath, [worker, 'work-checked', id], { input: bytes });
  if (pickup.status !== 0) throw new Error('Pickup unconfirmed. Check the original folder and run node demo.mts read.');
}

const reply = mode === 'save' ? await requestJobChecked(id, bytes) : await readJobStatusChecked(id, bytes);
if (!reply.ok) {
  throw new Error(`Request ${reply.outcome}. Stop and verify the original queue and input.`);
}

if (reply.receipt.status === 'pending') {
  console.log('pending');
} else {
  const result = await readJobResult(reply.receipt);
  if (!result.ok) throw new Error('Could not read the saved report.');
  console.log(JSON.stringify(result.value));
}
