// app/api/history/route.ts
// 과거 수위 데이터 조회
// 사용: /api/history?site=1401&region=seoul&from=2026-07-01T00:00:00&to=2026-07-07T23:59:59

import { NextResponse } from 'next/server';

const LOCAL_API_URL = process.env.LOCAL_API_URL!;
const LOCAL_API_TOKEN = process.env.LOCAL_API_TOKEN!;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const site   = searchParams.get('site');
  const region = searchParams.get('region');
  const from   = searchParams.get('from');
  const to     = searchParams.get('to');

  if (!site || !region) {
    return NextResponse.json({ error: 'site, region 파라미터 필요' }, { status: 400 });
  }


  // observed_at(실제 관측 시각) 기준으로 필터링.
  // 그래프에 표시되는 값도 observed_at이므로 검색 기준과 표시 기준을 통일했다.
  // 프론트엔드의 <input type="datetime-local">은 한국 로컬시간 문자열
  // ("2026-07-01T00:00:00")을 시간대 정보 없이 보내는데,
  // observed_at은 timestamptz라서 "+09:00"을 붙여 한국시간임을 명시해야
  // DB가 UTC로 오해하지 않는다.

  const toUtc = (v: string) =>
    new Date(`${v}+09:00`).toISOString().replace('.000Z', 'Z');

  const params = new URLSearchParams({ region, site_code: site, limit: '20000' });
  if (from) params.set('since', toUtc(from));
  if (to) params.set('until', toUtc(to));

  const res = await fetch(`${LOCAL_API_URL}/water-levels?${params}`, {
    headers: { 'x-api-token': LOCAL_API_TOKEN },
  });

  if (!res.ok) {
    console.error('history 조회 실패', res.status);
    return NextResponse.json({ error: '조회 실패' }, { status: 500 });
  }

  const data: unknown[] = await res.json();
  return NextResponse.json(data.reverse()); // 서버는 최신순, 그래프는 과거순
}