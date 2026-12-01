import { NextResponse } from 'next/server';
import { formDb } from '@/lib/form-db';
import { z } from 'zod';
import type { FormRecordResponse, ProposalsResponse } from '@/shared/types/api';

export const runtime = 'nodejs';

const submitSchema = z.object({
  name: z.string().min(1).max(100),
  email: z.string().email(),
  title: z.string().min(3).max(120),
  description: z.string().min(10).max(1000),
  category: z.string().max(50).optional(),
});

const approveSchema = z.object({
  id: z.string().min(1),
  approved: z.boolean(),
});

export const GET = async () => {
  try {
    const proposals = await formDb.proposal.findMany({
      where: { approved: true },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        title: true,
        description: true,
        category: true,
        createdAt: true,
      },
    });
    return NextResponse.json<ProposalsResponse>({
      ok: true,
      data: proposals.map((proposal) => ({ ...proposal, createdAt: proposal.createdAt.toISOString() })),
    });
  } catch (error) {
    console.error('[proposals GET]', error);
    return NextResponse.json({ ok: false, error: 'Internal error' }, { status: 500 });
  }
};

export const POST = async (request: Request) => {
  try {
    const body: unknown = await request.json();
    const parsed = submitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.issues }, { status: 400 });
    }
    const data = parsed.data;

    const record = await formDb.proposal.create({ data });

    return NextResponse.json<FormRecordResponse>({ ok: true, id: record.id });
  } catch (error) {
    console.error('[proposals POST]', error);
    return NextResponse.json({ ok: false, error: 'Internal error' }, { status: 500 });
  }
};

export const PATCH = async (request: Request) => {
  const adminKey = request.headers.get('x-admin-key');
  if (adminKey !== process.env.ADMIN_SECRET_KEY) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body: unknown = await request.json();
    const parsed = approveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.issues }, { status: 400 });
    }
    const { id, approved } = parsed.data;
    const record = await formDb.proposal.update({
      where: { id },
      data: { approved },
    });
    return NextResponse.json<FormRecordResponse>({ ok: true, id: record.id });
  } catch (error) {
    console.error('[proposals PATCH]', error);
    return NextResponse.json({ ok: false, error: 'Internal error' }, { status: 500 });
  }
};
