import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { verifyServerSession } from '@/shared/lib/server-auth';
import { logger } from '@/shared/lib/logger';
import { parseScheduleFile } from '@/modules/planner/server/schedule-importer';

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

function isSameOrigin(originHeader: string | null, hostHeader: string | null): boolean {
  if (!originHeader || !hostHeader) return true;
  try {
    return new URL(originHeader).host === hostHeader;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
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

  const auth = await verifyServerSession({
    cookies: cookieStore,
    secureCookies,
  });

  if (!auth.user) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Sesión requerida.' } },
      { status: 401 },
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: { code: 'MISSING_FILE', message: 'Adjunta un archivo .xlsx o .csv.' } },
        { status: 400 },
      );
    }

    const filename = file.name.trim();
    const lower = filename.toLowerCase();
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.csv')) {
      return NextResponse.json(
        { error: { code: 'UNSUPPORTED_TYPE', message: 'Solo se admiten archivos .xlsx o .csv.' } },
        { status: 400 },
      );
    }

    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: { code: 'INVALID_SIZE', message: 'El archivo debe pesar menos de 2 MB.' } },
        { status: 400 },
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const preview = await parseScheduleFile(Buffer.from(arrayBuffer), filename);

    return NextResponse.json({ preview });
  } catch (err) {
    logger.warn('planner.import.parse_failed', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      {
        error: {
          code: 'PARSE_ERROR',
          message:
            err instanceof Error
              ? err.message
              : 'No se pudo leer el archivo. Verifica el formato de la plantilla.',
        },
      },
      { status: 400 },
    );
  }
}
