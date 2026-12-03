import { NextResponse } from 'next/server';
import { selectProductUpdates, toRoadmapProductNews } from '@/lib/roadmap-source';
import { getM365UpdateSummaries } from '@/lib/update-summaries';

const COPILOT_STUDIO_PRODUCT = /copilot studio/i;

// The Learn release plan page this route used to scrape now redirects to the AI at
// Work roadmap, so Copilot Studio plans come from the shared roadmap data layer.
export async function GET() {
  try {
    const updates = await getM365UpdateSummaries();
    const items = selectProductUpdates(updates, COPILOT_STUDIO_PRODUCT).map(toRoadmapProductNews);

    if (!items.length) {
      return NextResponse.json(
        { error: 'Copilot Studio roadmap items unavailable' },
        { status: 502 }
      );
    }

    return NextResponse.json(items, {
      headers: {
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=1800',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('Error loading Copilot Studio roadmap items:', error);
    return NextResponse.json(
      { error: 'Copilot Studio roadmap items unavailable' },
      { status: 502 }
    );
  }
}
