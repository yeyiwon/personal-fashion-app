// Lambda entry. The Node.js 22 Lambda runtime ships AWS SDK v3, so it stays external to the bundle.
// NOT DEPLOYED / NOT VERIFIED ON AWS. Build: node scripts/build-lambda.mjs → dist-lambda/sync.zip
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, TransactWriteCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { makeHandler } from './handler';
import { dynamoStore } from './dynamoStore';

const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const commands = { Get: GetCommand, Put: PutCommand, Update: UpdateCommand, Query: QueryCommand, TransactWrite: TransactWriteCommand } as const;
const send = async ({ name, input }: { name: string; input: Record<string, unknown> }) =>
  (await doc.send(new (commands as Record<string, new (i: never) => never>)[name]!(input as never))) as unknown as Record<string, unknown>;

export const handler = makeHandler(dynamoStore(process.env.TABLE!, send));
