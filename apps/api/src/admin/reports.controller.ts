import { Controller, Get, Param, Query, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { ReportsService, type ReportName } from './reports.service';
import { AdminGuard } from './admin.guard';

const REPORTS: ReportName[] = [
  'users',
  'ledger',
  'colour-bets',
  'crash-bets',
  'originals-bets',
  'missions',
];

@Controller('admin/reports')
@UseGuards(AdminGuard)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get()
  list() {
    return { reports: REPORTS };
  }

  @Get(':report.csv')
  async export(
    @Param('report') report: string,
    @Res() res: Response,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): Promise<void> {
    const name = (REPORTS.includes(report as ReportName) ? report : 'ledger') as ReportName;
    const end = to ? new Date(to) : new Date();
    const start = from ? new Date(from) : new Date(end.getTime() - 30 * 86_400_000);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${name}-${start.toISOString().slice(0, 10)}-to-${end.toISOString().slice(0, 10)}.csv"`,
    );

    for await (const line of this.reports.csv(name, start, end)) {
      // Back-pressure: stop filling the socket buffer faster than it drains.
      if (!res.write(line)) {
        await new Promise((resolve) => res.once('drain', resolve));
      }
    }
    res.end();
  }
}
