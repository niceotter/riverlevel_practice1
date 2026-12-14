// app/api/seoul/route.ts
// 서울 하천 수위 API 프록시
//
// 서울 하천 수위 - Supabase에서 site_code별 최신 데이터만 조회해서 반환
// 더 이상 서울 열린데이터광장 API를 직접 호출하지 않음. 실시간 수집은 /api/cron/collect가 담당

import { NextResponse } from 'next/server';

const RIVER_API_URL = process.env.RIVER_API_URL!;
const RIVER_API_TOKEN = process.env.RIVER_API_TOKEN!;

export async function GET() {
  if (!RIVER_API_URL || !RIVER_API_TOKEN) {
    return NextResponse.json(
      { error: 'Seoul River API 환경변수가 설정되지 않았습니다.' },
      { status: 500 }
    );
  }

  try {
    // 최근 3시간치만 가져와서(사이트당 10분 간격 * 약 50개 지점 기준 넉넉한 범위)
    // recorded_at 최신순 정렬 후 site_code별 첫 번째(=최신) 행만 남긴다.
    // PostgREST는 DISTINCT ON을 지원하지 않아 앱단에서 dedupe.
    const now = Math.floor(Date.now() / 300_000) * 300_000;
    const since = new Date(now - 3 * 60 * 60 * 1000).toISOString().slice(0, 19) + 'Z';

    const upstream = await fetch(
      `${RIVER_API_URL}/water-levels?region=seoul&since=${since}&limit=1000`,
      {
        headers: { 'x-api-token': RIVER_API_TOKEN },
        next: { revalidate: 300 },
      }
    );

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Seoul River API 호출 실패: ${upstream.status}` },
        { status: upstream.status }
      );
    }

    const rows: Array<Record<string, unknown>> = await upstream.json();

    const latestBySite = new Map<string, Record<string, unknown>>();
    for (const row of rows) {
      const siteCode = String(row.site_code ?? '');
      if (siteCode && !latestBySite.has(siteCode)) {
        latestBySite.set(siteCode, row);
      }
    }

    return NextResponse.json({ rows: Array.from(latestBySite.values()) });
  } catch (err) {
    console.error('[/api/seoul] 오류:', err);
    return NextResponse.json({ error: 'Seoul River API 서버 오류' }, { status: 500 });
  }
}

// import { NextResponse } from 'next/server';

// export async function GET() {
//   const apiKey = process.env.SEOUL_API_KEY;
//   const apiUrl = process.env.SEOUL_API_URL;

//   if (!apiKey || !apiUrl) {
//     return NextResponse.json(
//       { error: 'API 환경변수가 설정되지 않았습니다.' },
//       { status: 500 }
//     );
//   }

//   try {
//     const upstream = await fetch(
//       `${apiUrl}/${apiKey}/json/ListRiverStageService/1/50`,
//       { next: { revalidate: 60 } }
//     );

//     if (!upstream.ok) {
//       return NextResponse.json(
//         { error: `서울 API 호출 실패: ${upstream.status}` },
//         { status: upstream.status }
//       );
//     }

//     const data = await upstream.json();
//     return NextResponse.json(data);

//   } catch (err) {
//     console.error('[/api/seoul] 오류:', err);
//     return NextResponse.json({ error: '서버 오류' }, { status: 500 });
//   }
// }
