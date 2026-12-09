import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { recordModelUsage } from '../daily-cap';

// 同じ表に同じ列を足す migration が 2 つ在ると、後に当てた方が `duplicate column name` で途中まで当たって止まる。
// 番号を付け直しても列の名前は重なるので、列の単位で照らす。

interface AddedColumn {
  table: string;
  column: string;
  file: string;
}

// SQLite の識別子は、そのまま・"…"・`…`・[…] のどれでも書ける。ADD の後の COLUMN は省ける。
const IDENT = '("[^"]+"|`[^`]+`|\\[[^\\]]+\\]|[A-Za-z_][A-Za-z0-9_]*)';
const ADD_COLUMN = new RegExp(`ALTER\\s+TABLE\\s+${IDENT}\\s+ADD\\s+(?:COLUMN\\s+)?${IDENT}`, 'gi');

function unquote(identifier: string): string {
  return identifier.replace(/^["`\[]|["`\]]$/g, '').toLowerCase();
}

function addedColumns(file: string, sql: string): AddedColumn[] {
  const withoutComments = sql.replace(/--[^\n]*/g, '');
  return Array.from(withoutComments.matchAll(ADD_COLUMN), (match) => ({
    table: unquote(match[1]),
    column: unquote(match[2]),
    file,
  }));
}

function duplicateColumns(files: ReadonlyArray<{ file: string; sql: string }>): string[] {
  const byKey = new Map<string, string[]>();
  for (const { file, sql } of files) {
    for (const added of addedColumns(file, sql)) {
      const key = `${added.table}.${added.column}`;
      byKey.set(key, [...(byKey.get(key) ?? []), added.file]);
    }
  }
  return Array.from(byKey.entries())
    .filter(([, owners]) => owners.length > 1)
    .map(([key, owners]) => `${key} は ${owners.join(' と ')} の両方が足す`);
}

function migrationFiles(): Array<{ file: string; sql: string }> {
  const dir = resolve(__dirname, '../../migrations');
  return readdirSync(dir)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((file) => ({ file, sql: readFileSync(resolve(dir, file), 'utf8') }));
}

describe('migration の列', () => {
  it('同じ表に同じ列を足す migration が 2 つ無い', () => {
    expect(duplicateColumns(migrationFiles())).toEqual([]);
  });

  it('0013 が足す列と recordModelUsage が更新する列が一致する', async () => {
    const file = '0013_chat_usage_breakdown.sql';
    const migrationSql = readFileSync(resolve(__dirname, '../../migrations', file), 'utf8');
    const declared = addedColumns(file, migrationSql)
      .filter(({ table }) => table === 'chat_daily_usage')
      .map(({ column }) => column);

    let updateSql = '';
    const db = {
      prepare(sql: string) {
        updateSql = sql;
        return { bind: () => ({ run: async () => ({ meta: { changes: 1 } }) }) };
      },
    } as unknown as D1Database;
    await recordModelUsage(db, '2026-01-01', { maxTokensHit: true });

    const assignments = /^\s*UPDATE\s+chat_daily_usage\s+SET\s+([\s\S]+?)\s+WHERE\b/i.exec(updateSql)?.[1] ?? '';
    const assignmentColumn = new RegExp(`(?:^|,)\\s*${IDENT}\\s*=`, 'g');
    const written = Array.from(assignments.matchAll(assignmentColumn), (match) => unquote(match[1]));

    // 両側が空でも Set は一致してしまう。先に、列の数（9）と、空でない事を確かめる。
    expect(declared, `${file} が足す列が 9 個ではない [${declared.join(', ')}]`).toHaveLength(9);
    expect(written, `recordModelUsage が書く列が 9 個ではない [${written.join(', ')}]`).toHaveLength(9);
    expect(new Set(written), `${file} [${declared.join(', ')}]\nrecordModelUsage [${written.join(', ')}]`)
      .toEqual(new Set(declared));
  });

  it.each([
    ['COLUMN を省く', 'ALTER TABLE submission_intake ADD industry TEXT;'],
    ['列名を引用符で囲む', 'ALTER TABLE submission_intake ADD COLUMN "industry" TEXT;'],
    ['表名を引用符で囲む', 'ALTER TABLE `submission_intake` ADD COLUMN [industry] TEXT;'],
  ])('反証: 正しい SQL の別の書き方（%s）でも、同じ列の重なりを検出する', (_label, sql) => {
    expect(duplicateColumns([...migrationFiles(), { file: '0006_other.sql', sql }])).toEqual([
      'submission_intake.industry は 0005_inquiry_context.sql と 0006_other.sql の両方が足す',
    ]);
  });

  it('反証: 資料請求の migration と同じ形（submission_intake に industry を足す）を足すと、表・列・2 つの file の名前を挙げて落ちる', () => {
    const accident = {
      file: '0006_document_request.sql',
      sql: "ALTER TABLE submission_intake ADD COLUMN industry TEXT NOT NULL DEFAULT '';",
    };
    expect(duplicateColumns([...migrationFiles(), accident])).toEqual([
      'submission_intake.industry は 0005_inquiry_context.sql と 0006_document_request.sql の両方が足す',
    ]);
  });
});
