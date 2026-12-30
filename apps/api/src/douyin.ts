import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Post,
  Req,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { createHash } from 'node:crypto';
import { unzipSync, strFromU8 } from 'fflate';
import { XMLParser } from 'fast-xml-parser';
import { DatabaseService } from './shared/database.service';
import { Roles } from './shared/roles.decorator';

const daily =
  '日期 投稿量 总播放量 总点赞量 总分享量 总评论量 5秒完播率 2秒跳出率 封面点击率 平均播放时长'.split(
    ' ',
  );
const works =
  '作品名称 发布时间 体裁 审核状态 播放量 完播率 5s完播率 封面点击率 2s跳出率 平均播放时长 点赞量 分享量 评论量 收藏量 主页访问量 粉丝增量'.split(
    ' ',
  );
const invalid = (message: string): never => {
  throw new BadRequestException(message);
};
const list = (v: any) => (v == null ? [] : Array.isArray(v) ? v : [v]);

// Only the first worksheet and text dictionary from the official XLSX exports are needed.
function readSheet(bytes: Buffer): string[][] {
  if (!bytes.length || bytes.length > 600000) invalid('单份 Excel 文件不能超过 600 KB');
  let remaining = 6_000_000;
  const files = unzipSync(bytes, {
    filter(entry) {
      if (!['xl/sharedStrings.xml', 'xl/worksheets/sheet1.xml'].includes(entry.name)) return false;
      remaining -= entry.originalSize;
      if (remaining < 0) invalid('表格过大，请分批导入');
      return true;
    },
  });
  const parser = new XMLParser({
    ignoreAttributes: false,
    parseTagValue: false,
    processEntities: false,
    removeNSPrefix: true,
  });
  const read = (key: string) => {
    const xml = strFromU8(files[key]);
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) invalid('不支持此工作簿');
    return parser.parse(xml);
  };
  const shared = files['xl/sharedStrings.xml'] ? list(read('xl/sharedStrings.xml').sst.si) : [];
  const text = (s: any) =>
    String(
      s?.t ??
        list(s?.r)
          .map((r) => r.t)
          .join(''),
    );
  const rows = list(read('xl/worksheets/sheet1.xml').worksheet.sheetData.row);
  if (rows.length < 2 || rows.length > 5001) invalid('每份表格需要 1 至 5000 条记录');
  return rows
    .map((row) => {
      const values: string[] = [];
      for (const cell of list(row.c)) {
        if ('f' in cell) invalid('不接受含公式的工作表');
        const col = /^([A-Z])\d+$/.exec(cell['@_r']);
        if (!col) continue;
        values[col[1].charCodeAt(0) - 65] = (
          cell['@_t'] === 's'
            ? text(shared[Number(cell.v)])
            : cell['@_t'] === 'inlineStr'
              ? text(cell.is)
              : String(cell.v ?? '')
        ).trim();
      }
      return values;
    })
    .filter((row) => row.some(Boolean));
}

function parse(bytes: Buffer) {
  const [header, ...rows] = readSheet(bytes);
  const work = header.includes('发布时间');
  const fields = work ? works : daily;
  if (
    !rows.length ||
    fields.some((k) => header.indexOf(k) < 0 || header.indexOf(k) !== header.lastIndexOf(k))
  )
    invalid('请选择抖音「作品列表」或「短视频全量指标」原始表格，检查表头');
  return rows.map((row, i) => {
    const value = (k: string) => row[header.indexOf(k)] ?? '';
    const fail = (k: string) => invalid('第 ' + (i + 2) + ' 行的' + k + '格式有误');
    const stamp = value(work ? '发布时间' : '日期');
    const date = stamp.slice(0, 10);
    if (
      !(work ? /^\d{4}-\d\d-\d\d [0-2]\d:[0-5]\d:[0-5]\d$/ : /^\d{4}-\d\d-\d\d$/).test(stamp) ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date ||
      (work && Number(stamp.slice(11, 13)) > 23)
    )
      fail('日期');
    const num = (k: string, mode: 'rate' | 'time' | 'count' = 'count') => {
      const raw = value(k);
      if (/^(?:-{1,2})?$/.test(raw)) return null;
      const clean =
        mode === 'time' ? raw.replace(/s$/, '') : mode === 'rate' ? raw.replace(/%$/, '') : raw;
      if (!/^-?\d+(\.\d+)?$/.test(clean)) fail(k);
      const n = Number(clean) / (mode === 'rate' && raw.endsWith('%') ? 100 : 1);
      if (
        !Number.isFinite(n) ||
        (mode === 'count' && !Number.isSafeInteger(n)) ||
        (mode === 'rate' && n > 1) ||
        (mode !== 'count' && n < 0)
      )
        fail(k);
      return n;
    };
    const common = {
      date,
      views: num(work ? '播放量' : '总播放量'),
      likes: num(work ? '点赞量' : '总点赞量'),
      shares: num(work ? '分享量' : '总分享量'),
      comments: num(work ? '评论量' : '总评论量'),
      five: num(work ? '5s完播率' : '5秒完播率', 'rate'),
      bounce: num(work ? '2s跳出率' : '2秒跳出率', 'rate'),
      clicks: num('封面点击率', 'rate'),
      seconds: num('平均播放时长', 'time'),
    };
    if (!work) return { key: date, kind: 'day', payload: { ...common, posts: num('投稿量') } };
    const genre = value('体裁');
    const type = genre === '图文' ? '图文' : genre.includes('视频') ? '视频' : fail('体裁');
    // Publication time is stable across title edits. Never persist titles, status or time of day.
    const key = createHash('sha256').update(stamp).digest('hex');
    return {
      key,
      kind: 'work',
      payload: {
        ...common,
        type,
        complete: num('完播率', 'rate'),
        saves: num('收藏量'),
        visits: num('主页访问量'),
        fans: num('粉丝增量'),
      },
    };
  });
}

export function snapshot(db: DatabaseService) {
  const records = db.query<{ id: number; kind: string; payload: string }>(
    'SELECT id,kind,payload FROM creator_stats ORDER BY id',
  );
  const days: { date: string }[] = [],
    items: Record<string, unknown>[] = [];
  for (const r of records) {
    const value = JSON.parse(r.payload);
    if (r.kind === 'day') days.push(value);
    else items.push({ ...value, name: '作品' + String(items.length + 1).padStart(3, '0') });
  }
  days.sort((a, b) => a.date.localeCompare(b.date));
  return { days, items };
}

export function importBooks(db: DatabaseService, files: Buffer[]) {
  let records: ReturnType<typeof parse>;
  try {
    records = files.flatMap(parse);
  } catch (e) {
    if (e instanceof BadRequestException) throw e;
    invalid('无法读取 XLSX，请使用抖音原始导出文件');
  }
  return db.transaction(() => {
    let added = 0,
      updated = 0,
      unchanged = 0;
    const seen = new Map<string, string>();
    for (const { key, kind, payload } of records) {
      const json = JSON.stringify(payload);
      if (seen.has(key) && seen.get(key) !== json)
        invalid('同一批次内日期或发布时间冲突，请核实后重新导入');
      seen.set(key, json);
      const old = db.get<{ payload: string }>('SELECT payload FROM creator_stats WHERE source_key=?', [
        key,
      ]);
      if (old?.payload === json) {
        unchanged++;
        continue;
      }
      if (old) updated++;
      else added++;
      db.run(
        'INSERT INTO creator_stats(source_key,kind,payload) VALUES(?,?,?) ON CONFLICT(source_key) DO UPDATE SET payload=excluded.payload',
        [key, kind, json],
      );
    }
    return { added, updated, unchanged, ...snapshot(db) };
  });
}

@Controller('creator')
export class CreatorController {
  constructor(private db: DatabaseService) {}
  private local(req: FastifyRequest) {
    if (
      req.headers['x-forwarded-for'] ||
      req.headers.forwarded ||
      !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.ip)
    )
      throw new ForbiddenException('真实数据仅限本机访问');
  }
  @Get()
  @Header('Cache-Control', 'no-store')
  read(@Req() req: FastifyRequest) {
    this.local(req);
    return snapshot(this.db);
  }
  @Post('import')
  @Roles('analyst')
  upload(@Body() body: { files: string[] }, @Req() req: FastifyRequest) {
    this.local(req);
    if (
      !Array.isArray(body?.files) ||
      !body.files.length ||
      body.files.length > 10 ||
      body.files.some((f) => typeof f !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(f))
    )
      invalid('请选择 1 至 10 份 XLSX');
    return importBooks(
      this.db,
      body.files.map((f) => Buffer.from(f, 'base64')),
    );
  }
}
