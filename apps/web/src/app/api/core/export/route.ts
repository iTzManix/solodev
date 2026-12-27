import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { DEFAULT_TIMEZONE, getLocalDateString } from '@/shared/lib/date';
import {
  createUserBackendClient,
  getServerSessionContext,
} from '@/shared/lib/server-auth';
import {
  buildHabitsAndCheckinsCsv,
  buildTransactionsCsv,
  buildWorkoutsCsv,
  type ExportTables,
} from '@/modules/core/lib/export-csv';

const ALLOWED_FORMATS = new Set([
  'json',
  'csv-transactions',
  'csv-workouts',
  'csv-habits',
]);

function isSameOrigin(originHeader: string | null, hostHeader: string | null): boolean {
  if (!originHeader || !hostHeader) return true;
  try {
    return new URL(originHeader).host === hostHeader;
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const host = headerStore.get('host');
  const origin = headerStore.get('origin');
  const proto = headerStore.get('x-forwarded-proto') ?? 'https';
  const secureCookies = proto === 'https' || Boolean(host?.startsWith('localhost'));

  if (!isSameOrigin(origin, host)) {
    return NextResponse.json(
      { error: { code: 'INVALID_ORIGIN', message: 'Origen no autorizado.' } },
      { status: 403 },
    );
  }

  const session = await getServerSessionContext({ cookies: cookieStore, secureCookies });
  if (!session.user || !session.accessToken) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Sesión requerida.' } },
      { status: 401 },
    );
  }

  const url = new URL(request.url);
  const format = (url.searchParams.get('format') ?? 'json').trim();
  if (!ALLOWED_FORMATS.has(format)) {
    return NextResponse.json(
      { error: { code: 'INVALID_FORMAT', message: 'Formato de exportación no válido.' } },
      { status: 400 },
    );
  }

  const dbClient = createUserBackendClient(session.accessToken);
  if (!dbClient) {
    return NextResponse.json(
      { error: { code: 'BACKEND_NOT_CONFIGURED', message: 'Backend no disponible.' } },
      { status: 503 },
    );
  }

  const { data, error } = await dbClient.rpc('export_user_data');
  if (error || !data) {
    return NextResponse.json(
      { error: { code: 'EXPORT_FAILED', message: 'No se pudo generar la exportación.' } },
      { status: 500 },
    );
  }

  const today = getLocalDateString(new Date(), DEFAULT_TIMEZONE);
  const payload = data as { tables?: ExportTables };
  const tables = payload.tables ?? {};

  if (format === 'json') {
    const body = JSON.stringify(data, null, 2);
    return new NextResponse(body, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="solodev-backup-${today}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  let csv = '';
  let fileName = `solodev-export-${today}.csv`;
  if (format === 'csv-transactions') {
    csv = buildTransactionsCsv(tables);
    fileName = `solodev-transacciones-${today}.csv`;
  } else if (format === 'csv-workouts') {
    csv = buildWorkoutsCsv(tables);
    fileName = `solodev-entrenamientos-${today}.csv`;
  } else if (format === 'csv-habits') {
    csv = buildHabitsAndCheckinsCsv(tables);
    fileName = `solodev-habitos-checkins-${today}.csv`;
  }

  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Cache-Control': 'no-store',
    },
  });
}
