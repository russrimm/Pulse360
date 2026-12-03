/**
 * PowerPoint exporter. pptxgenjs is loaded with a dynamic import so it is only
 * pulled in when a deck is requested. All text is plain (see ReportItem) and
 * pptxgenjs XML-escapes it; hyperlinks are limited to vetted https URLs.
 */

import type PptxGenJS from 'pptxgenjs';
import {
  displayDate,
  reportSubtitle,
  reportTitle,
  resolveReportUrl,
  sectionLabel,
  sectionNote,
  truncationNote,
  type ExportContext,
} from './format';
import { cleanText } from './filters';
import { REPORT_LIMITS, type ReportItem, type ReportResult } from './types';

type PptxConstructor = new () => PptxGenJS;
type TableRow = PptxGenJS.TableRow;

export const PPTX_ROWS_PER_SLIDE = 8;

const FONT = 'Segoe UI';
const COLOR = {
  accent: '0369A1',
  accentDark: '075985',
  text: '1F2937',
  muted: '4B5563',
  white: 'FFFFFF',
  band: 'F1F5F9',
  line: 'CBD5E1',
  link: '0F6CBD',
};

async function loadPptxConstructor(): Promise<PptxConstructor> {
  const loaded = (await import('pptxgenjs')) as unknown as {
    default?: PptxConstructor | { default?: PptxConstructor };
  } & PptxConstructor;
  const candidate = loaded.default ?? loaded;
  // CommonJS interop can nest the class one level deeper.
  const ctor = (candidate as { default?: PptxConstructor }).default ?? candidate;
  return ctor as PptxConstructor;
}

function headerCell(text: string): PptxGenJS.TableCell {
  return {
    text,
    options: {
      bold: true,
      fontSize: 10,
      fontFace: FONT,
      color: COLOR.white,
      fill: { color: COLOR.accent },
      valign: 'middle',
    },
  };
}

function bodyCell(text: string, rowIndex: number, url = ''): PptxGenJS.TableCell {
  return {
    text,
    options: {
      fontSize: 9,
      fontFace: FONT,
      color: url ? COLOR.link : COLOR.text,
      fill: { color: rowIndex % 2 === 0 ? COLOR.white : COLOR.band },
      valign: 'top',
      ...(url ? { hyperlink: { url, tooltip: text }, underline: { style: 'sng' as const } } : {}),
    },
  };
}

function itemRow(item: ReportItem, rowIndex: number, context: ExportContext): TableRow {
  const url = resolveReportUrl(item.url, context.origin);
  return [
    bodyCell(cleanText(item.title, 110), rowIndex, url),
    bodyCell(cleanText(item.products.join(', '), 60), rowIndex),
    bodyCell(
      `${displayDate(item.date)}${item.dateLabel ? `\n${cleanText(item.dateLabel, 30)}` : ''}`,
      rowIndex
    ),
    bodyCell(cleanText(item.status, 60), rowIndex),
    bodyCell(cleanText(item.summary, 170), rowIndex),
  ];
}

function addHeading(slide: PptxGenJS.Slide, text: string): void {
  slide.addText(text, {
    x: 0.5,
    y: 0.3,
    w: 12.3,
    h: 0.5,
    fontSize: 18,
    bold: true,
    color: COLOR.accentDark,
    fontFace: FONT,
  });
}

/** Builds the deck and returns the .pptx bytes. */
export async function buildReportPptx(
  result: ReportResult,
  context: ExportContext = {}
): Promise<Uint8Array> {
  const PptxGen = await loadPptxConstructor();
  const pptx = new PptxGen();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'Pulse 360';
  pptx.title = reportTitle();

  const titleSlide = pptx.addSlide();
  titleSlide.background = { color: COLOR.accent };
  titleSlide.addText(reportTitle(), {
    x: 0.8,
    y: 2.0,
    w: 11.5,
    h: 1.2,
    fontSize: 34,
    bold: true,
    color: COLOR.white,
    fontFace: FONT,
  });
  titleSlide.addText(cleanText(reportSubtitle(result), 300), {
    x: 0.8,
    y: 3.3,
    w: 11.5,
    h: 0.8,
    fontSize: 14,
    color: 'E0F2FE',
    fontFace: FONT,
  });

  const overview = pptx.addSlide();
  addHeading(overview, 'Overview');
  const overviewRows: TableRow[] = [
    [headerCell('Source'), headerCell('Items'), headerCell('Notes')],
    ...result.sections.map((section, index): TableRow => {
      const note = sectionNote(section) ?? truncationNote(section) ?? '';
      return [
        bodyCell(sectionLabel(section), index),
        bodyCell(section.state === 'ready' ? String(section.total) : '—', index),
        bodyCell(cleanText(note, 160), index),
      ];
    }),
  ];
  overview.addTable(overviewRows, {
    x: 0.5,
    y: 1.0,
    w: 12.3,
    colW: [3.6, 1.2, 7.5],
    border: { type: 'solid', pt: 0.5, color: COLOR.line },
  });

  for (const section of result.sections) {
    const label = sectionLabel(section);
    const note = sectionNote(section);
    if (note) {
      const slide = pptx.addSlide();
      addHeading(slide, label);
      slide.addText(cleanText(note, 300), {
        x: 0.5,
        y: 1.2,
        w: 12.3,
        h: 1,
        fontSize: 14,
        color: COLOR.muted,
        fontFace: FONT,
      });
      continue;
    }

    const items = section.items.slice(0, REPORT_LIMITS.maxPptxItemsPerSource);
    for (let start = 0; start < items.length; start += PPTX_ROWS_PER_SLIDE) {
      const chunk = items.slice(start, start + PPTX_ROWS_PER_SLIDE);
      const slide = pptx.addSlide();
      addHeading(slide, `${label} (${start + 1}–${start + chunk.length} of ${section.total})`);
      slide.addTable(
        [
          [
            headerCell('Title'),
            headerCell('Products'),
            headerCell('Date'),
            headerCell('Status'),
            headerCell('Summary'),
          ],
          ...chunk.map((item, index) => itemRow(item, index, context)),
        ],
        {
          x: 0.5,
          y: 1.0,
          w: 12.3,
          colW: [3.4, 2.0, 1.2, 1.5, 4.2],
          border: { type: 'solid', pt: 0.5, color: COLOR.line },
        }
      );
      if (start + PPTX_ROWS_PER_SLIDE >= items.length) {
        const footnote = [
          truncationNote(section, items.length) &&
            `${truncationNote(section, items.length)} Export CSV for the full list.`,
          ...section.warnings,
        ]
          .filter(Boolean)
          .join(' ');
        if (footnote) {
          slide.addText(cleanText(footnote, 300), {
            x: 0.5,
            y: 6.8,
            w: 12.3,
            h: 0.4,
            fontSize: 9,
            color: COLOR.muted,
            fontFace: FONT,
          });
        }
      }
    }
  }

  const output = await pptx.write({ outputType: 'nodebuffer' });
  return output as Uint8Array;
}
