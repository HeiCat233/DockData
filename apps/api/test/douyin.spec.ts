import { zipSync, strToU8 } from 'fflate';
import { DatabaseService } from '../src/shared/database.service';
import { importBooks, snapshot } from '../src/douyin';

function book(...rows: string[][]) {
  const xml = rows
    .map(
      (row) =>
        '<row>' +
        row
          .map(
            (v, i) =>
              '<c r="' + String.fromCharCode(65 + i) + '1" t="inlineStr"><is><t>' + v + '</t></is></c>',
          )
          .join('') +
        '</row>',
    )
    .join('');
  return Buffer.from(
    zipSync({
      'xl/worksheets/sheet1.xml': strToU8('<worksheet><sheetData>' + xml + '</sheetData></worksheet>'),
    }),
  );
}
const fields =
  '日期 投稿量 总播放量 总点赞量 总分享量 总评论量 5秒完播率 2秒跳出率 封面点击率 平均播放时长'.split(
    ' ',
  );
const row = '2026-01-01 0 15 2 0 -2 40% - 0% 2.5s'.split(' ');
const work =
  '作品名称 发布时间 体裁 审核状态 播放量 完播率 5s完播率 封面点击率 2s跳出率 平均播放时长 点赞量 分享量 评论量 收藏量 主页访问量 粉丝增量'.split(
    ' ',
  );
describe('creator import', () => {
  let db: DatabaseService;
  beforeEach(() => {
    process.env.DATABASE_PATH = ':memory:';
    process.env.SEED_ON_START = 'false';
    db = new DatabaseService();
  });
  afterEach(() => db.onModuleDestroy());
  it('preserves units, missing data, negative corrections and idempotent daily updates', () => {
    const sheet = book(fields, row);
    const r = importBooks(db, [sheet, sheet]);
    expect(r).toMatchObject({
      added: 1,
      unchanged: 1,
      days: [{ five: 0.4, bounce: null, clicks: 0, seconds: 2.5, comments: -2 }],
    });
    expect(importBooks(db, [book(fields, [...row.slice(0, 2), '20', ...row.slice(3)])])).toMatchObject({
      updated: 1,
      days: [{ views: 20 }],
    });
  });
  it('discards identity and preserves stable anonymous numbers', () => {
    const values = [
      'private-title',
      '2026-01-02 13:02:01',
      '1min-视频',
      '自见',
      ...'110 0.13 0.25 0 0 4 5 1 2 3 4 0'.split(' '),
    ];
    expect(importBooks(db, [book(work, values)]).items[0]).toMatchObject({
      name: '作品001',
      type: '视频',
      complete: 0.13,
    });
    expect(JSON.stringify(db.query('SELECT * FROM creator_stats'))).not.toMatch(
      /private-title|13:02:01|自见/,
    );
    values[0] = 'new title';
    expect(importBooks(db, [book(work, values)]).unchanged).toBe(1);
  });
  it('rolls back conflicting rows and rejects malformed sources', () => {
    expect(() => importBooks(db, [book(fields, row, ['2026-01-01', '3', ...row.slice(2)])])).toThrow();
    expect(() => importBooks(db, [book(fields, ['2026-02-30', ...row.slice(1)])])).toThrow();
    expect(() => importBooks(db, [Buffer.from('broken')])).toThrow();
    expect(snapshot(db)).toEqual({ days: [], items: [] });
  });
});
