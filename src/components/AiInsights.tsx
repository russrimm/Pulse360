'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { fetchAiStatus } from '@/lib/ai/client';
import type { AiDigestSource, AiItemSource } from '@/lib/ai/types';

const AiInsightsPanel = dynamic(() => import('./AiInsightsPanel').then(mod => mod.AiInsightsPanel), {
  ssr: false,
  loading: () => null,
});

interface AiInsightsBaseProps {
  className?: string;
}

export interface AiItemInsightsProps extends AiInsightsBaseProps {
  mode?: 'item';
  source: AiItemSource;
  id: string;
  /** Required only for sources the server cannot look up by ID (fabric, productnews). */
  title?: string;
  text?: string;
  published?: string;
}

export interface AiDigestInsightsProps extends AiInsightsBaseProps {
  mode: 'digest';
  source: AiDigestSource;
  heading?: string;
}

export type AiInsightsProps = AiItemInsightsProps | AiDigestInsightsProps;

/**
 * The one slot every surface mounts. It renders nothing, and loads none of the
 * panel code, unless the server reports that an AI provider is configured, so
 * the feature is invisible when it is off.
 */
export function AiInsights(props: AiInsightsProps) {
  const [isEnabled, setIsEnabled] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    void fetchAiStatus().then(status => {
      if (isCurrent) setIsEnabled(status.enabled);
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  if (!isEnabled) return null;
  return <AiInsightsPanel {...props} />;
}
