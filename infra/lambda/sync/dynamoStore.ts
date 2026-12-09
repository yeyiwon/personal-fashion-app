// BELLO · DynamoDB adapter for the sync store (single table, on-demand). NOT VERIFIED AGAINST AWS: written to the
// DynamoDB API shapes and exercised only through a fake client in tests. Install @aws-sdk/lib-dynamodb when deploying.
//   pk = USER#<sub>          sk = REC#<kind>#<id>      → current record (conditional write on rev, with its log entry, in one transaction)
//   pk = USER#<sub>          sk = LOG#<seq:12>         → change log (pull reads sk > LOG#<after>)
//   pk = USER#<sub>          sk = META                 → seq counter (atomic ADD)
//   pk = USER#<sub>          sk = CONFLICT#<at>#<key>  → kept-aside versions, TTL 90 days
// Every item is under the user's partition, so IAM can additionally pin access with dynamodb:LeadingKeys.
import { key, type SyncRecord } from '../../../core/sync/protocol';
import type { Change, SyncStore } from '../../../core/sync/server';
type Send = (command: { name: string; input: Record<string, unknown> }) => Promise<Record<string, unknown>>;
const pk = (u: string) => 'USER#' + u, seqKey = (n: number) => 'LOG#' + String(n).padStart(12, '0');
export function dynamoStore(table: string, send: Send): SyncStore {
  return {
    async get(user, k) { const r = await send({ name: 'Get', input: { TableName: table, Key: { pk: pk(user), sk: 'REC#' + k }, ConsistentRead: true } }); return (r.Item as { record?: SyncRecord } | undefined)?.record; },
    async commit(user, rec, expected) {
      // 1) reserve a sequence number (atomic counter); 2) write record + log entry in ONE transaction.
      // A failed condition leaves a gap in the sequence, which pull tolerates; it never leaves a record unlogged.
      const r = await send({ name: 'Update', input: { TableName: table, Key: { pk: pk(user), sk: 'META' }, UpdateExpression: 'ADD seq :one', ExpressionAttributeValues: { ':one': 1 }, ReturnValues: 'UPDATED_NEW' } });
      const seq = Number((r.Attributes as { seq: number }).seq);
      try {
        await send({ name: 'TransactWrite', input: { TransactItems: [
          { Put: { TableName: table, Item: { pk: pk(user), sk: 'REC#' + key(rec), rev: rec.rev, record: rec },
            ConditionExpression: expected === null ? 'attribute_not_exists(sk)' : 'rev = :e', ...(expected === null ? {} : { ExpressionAttributeValues: { ':e': expected } }) } },
          { Put: { TableName: table, Item: { pk: pk(user), sk: seqKey(seq), record: rec } } },
        ] } });
        return seq;
      } catch (e) { if ((e as { name?: string }).name === 'TransactionCanceledException') return null; throw e; }
    },
    async changes(user, after, limit) {
      const r = await send({ name: 'Query', input: { TableName: table, KeyConditionExpression: 'pk = :p AND sk BETWEEN :a AND :z',
        ExpressionAttributeValues: { ':p': pk(user), ':a': seqKey(after + 1), ':z': 'LOG#999999999999' }, Limit: limit, ConsistentRead: true } });
      return ((r.Items ?? []) as { sk: string; record: SyncRecord }[]).map(i => ({ seq: Number(i.sk.slice(4)), record: i.record } as Change));
    },
    async conflict(user, c) {
      await send({ name: 'Put', input: { TableName: table, Item: { pk: pk(user), sk: `CONFLICT#${c.at}#${key(c.other)}`, kept: c.kept, other: c.other, expiresAt: Math.floor(Date.parse(c.at) / 1000) + 90 * 86400 } } });
    },
  };
}
