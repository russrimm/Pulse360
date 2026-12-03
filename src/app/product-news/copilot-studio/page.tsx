'use client';

import { FeedQueryGrid } from '@/components/FeedGrid';
import { ProductNewsLayout } from '@/components/ProductNewsLayout';
import { SourceNote } from '@/components/SourceNote';
import { getCopilotStudioNews } from '@/lib/api.client';
import { getProductNewsFeed } from '@/lib/product-news';
import {
  RELEASE_PLANNER_RETIRED_NOTE,
  ROADMAP_SOURCE_LABEL,
  ROADMAP_URL,
} from '@/lib/roadmap-source';

const feed = getProductNewsFeed('/product-news/copilot-studio');

export default function CopilotStudioNewsPage() {
  return (
    <ProductNewsLayout title={feed.title} description={feed.description} icon={feed.icon}>
      <SourceNote source={ROADMAP_SOURCE_LABEL} href={ROADMAP_URL}>
        {RELEASE_PLANNER_RETIRED_NOTE}
      </SourceNote>
      <FeedQueryGrid
        queryKey="copilotStudioNews"
        queryFn={getCopilotStudioNews}
        productIcon={feed.icon}
      />
    </ProductNewsLayout>
  );
}
