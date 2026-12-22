import { Injectable, Module } from '@nestjs/common';
import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import type { Category, Video } from '@dock/contracts';
import { DatabaseService } from '../../shared/database.service';

export interface VideoListResponse {
  items: Video[];
  total: number;
  page: number;
  pageSize: number;
}

@Injectable()
export class CatalogService {
  constructor(private readonly db: DatabaseService) {}

  categories(): Category[] {
    const rows = this.db.query<{ id: number; parent_id: number | null; name: string; level: number }>(
      'SELECT id, parent_id, name, level FROM categories ORDER BY level, id',
    );
    const nodes = new Map<number, Category>();
    for (const row of rows) {
      nodes.set(row.id, {
        id: row.id,
        parentId: row.parent_id,
        name: row.name,
        level: row.level as 1 | 2,
        children: [],
      });
    }
    const roots: Category[] = [];
    for (const node of nodes.values()) {
      if (node.parentId == null) roots.push(node);
      else nodes.get(node.parentId)?.children?.push(node);
    }
    return roots;
  }

  videos(query: { categoryId?: string; q?: string; sort?: string; page?: string; pageSize?: string }): VideoListResponse {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 20));
    const where: string[] = [];
    const params: unknown[] = [];
    const categoryId = query.categoryId ? Number(query.categoryId) : NaN;
    if (Number.isFinite(categoryId)) {
      const category = this.db.get<{ id: number; level: number }>(
        'SELECT id, level FROM categories WHERE id = ?',
        [categoryId],
      );
      if (category?.level === 1) {
        where.push('parent_category_id = ?');
        params.push(categoryId);
      } else if (category?.level === 2) {
        where.push('category_id = ?');
        params.push(categoryId);
      }
    }
    if (query.q?.trim()) {
      where.push('title LIKE ?');
      params.push(`%${query.q.trim()}%`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const order =
      query.sort === 'duration'
        ? 'duration_sec DESC, id'
        : query.sort === 'title'
          ? 'title ASC, id'
          : 'id ASC';
    const total = this.db.get<{ count: number }>(`SELECT COUNT(*) AS count FROM videos ${whereSql}`, params)!.count;
    const rows = this.db.query<{
      id: number;
      title: string;
      category_id: number;
      parent_category_id: number;
      duration_sec: number;
    }>(
      `SELECT id, title, category_id, parent_category_id, duration_sec FROM videos ${whereSql} ORDER BY ${order} LIMIT ? OFFSET ?`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    return {
      items: rows.map((row) => ({
        id: row.id,
        title: row.title,
        categoryId: row.category_id,
        parentCategoryId: row.parent_category_id,
        durationSec: row.duration_sec,
      })),
      total: Number(total),
      page,
      pageSize,
    };
  }

  video(id: number): Video {
    const row = this.db.get<{
      id: number;
      title: string;
      category_id: number;
      parent_category_id: number;
      duration_sec: number;
    }>('SELECT id, title, category_id, parent_category_id, duration_sec FROM videos WHERE id = ?', [id]);
    if (!row) throw new NotFoundException(`视频 ${id} 不存在`);
    return {
      id: row.id,
      title: row.title,
      categoryId: row.category_id,
      parentCategoryId: row.parent_category_id,
      durationSec: row.duration_sec,
    };
  }
}

@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('categories')
  categories(): Category[] {
    return this.catalog.categories();
  }

  @Get('videos')
  videos(
    @Query('categoryId') categoryId?: string,
    @Query('q') q?: string,
    @Query('sort') sort?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ): VideoListResponse {
    return this.catalog.videos({ categoryId, q, sort, page, pageSize });
  }

  @Get('videos/:id')
  video(@Param('id') id: string): Video {
    return this.catalog.video(Number(id));
  }
}

@Module({
  controllers: [CatalogController],
  providers: [CatalogService],
  exports: [CatalogService],
})
export class CatalogModule {}
