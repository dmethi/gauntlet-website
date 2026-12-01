import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getAllTransactionsByLeague, getTransactionsByWeek } from '@/lib/api-replacements';
import type { LeagueTransaction } from '@/lib/api-replacements';
import type { LeagueTransactionsResponse } from '@/shared/types/api';

export const dynamic = 'force-dynamic';

export const GET = async (request: NextRequest, props: { params: Promise<{ leagueId: string }> }) => {
  const params = await props.params;
  try {
    const { searchParams } = new URL(request.url);
    const leagueId = params.leagueId;
    const weekParam = searchParams.get('week');
    const limit = Number.parseInt(searchParams.get('limit') || '0');
    const offset = Number.parseInt(searchParams.get('offset') || '0');

    if (!leagueId) {
      return NextResponse.json({ error: 'League ID is required' }, { status: 400 });
    }

    let transactions: LeagueTransaction[];
    let week: number | 'all' = 'all';

    if (weekParam) {
      // Fetch specific week
      week = Number.parseInt(weekParam, 10);
      if (!Number.isFinite(week) || week < 1 || week > 18) {
        return NextResponse.json({ error: 'Invalid week parameter' }, { status: 400 });
      }
      transactions = await getTransactionsByWeek(leagueId, week);
    } else {
      // Fetch all transactions across all weeks
      transactions = await getAllTransactionsByLeague(leagueId);
    }

    // Apply pagination if requested
    let paginatedTransactions = transactions;
    if (limit > 0) {
      paginatedTransactions = transactions.slice(offset, offset + limit);
    }

    return NextResponse.json<LeagueTransactionsResponse>({
      ok: true,
      data: paginatedTransactions.map((transaction) => ({
        ...transaction,
        createdAt: transaction.createdAt.toISOString(),
      })),
      count: paginatedTransactions.length,
      totalCount: transactions.length,
      week,
      leagueId,
      dbQueries: 0,
      dataSource: 'sleeper-api',
    });
  } catch (error) {
    console.error('Error fetching transactions:', error);
    return NextResponse.json(
      {
        error: 'Failed to fetch transactions',
        message: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    );
  }
};
