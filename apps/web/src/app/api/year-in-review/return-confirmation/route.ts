import { NextResponse } from 'next/server';
import { formDb } from '@/lib/form-db';
import { z } from 'zod';
import type { FormRecordResponse } from '@/shared/types/api';

export const runtime = 'nodejs';

const schema = z.object({
  name: z.string().min(1).max(100),
  email: z.string().email(),
  team: z.string().min(1).max(100).optional(),
});

export const POST = async (request: Request) => {
  try {
    const body: unknown = await request.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.issues }, { status: 400 });
    }
    const data = parsed.data;

    const record = await formDb.returnConfirmation.upsert({
      where: { email: data.email },
      update: { name: data.name, team: data.team },
      create: data,
    });

    return NextResponse.json<FormRecordResponse>({ ok: true, id: record.id });
  } catch (error) {
    console.error('[return-confirmation]', error);
    return NextResponse.json({ ok: false, error: 'Internal error' }, { status: 500 });
  }
};
