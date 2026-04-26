import mammoth from 'mammoth';
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const parseDocumentFile = async (file: File): Promise<string> => {
  const lowerName = file.name.toLowerCase();
  const extension = lowerName.substring(lowerName.lastIndexOf('.') + 1);

  if (file.type === 'application/pdf' || extension === 'pdf') {
    return parsePdf(file);
  }

  if (
    file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    extension === 'docx'
  ) {
    return parseDocx(file);
  }

  if (file.type.startsWith('text/') || extension === 'txt') {
    return await file.text();
  }

  throw new Error('Unsupported file type. Please upload a PDF, DOCX, or TXT document.');
};

const parsePdf = async (file: File): Promise<string> => {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = getDocument({ data: arrayBuffer });
  const pdf: PDFDocumentProxy = await loadingTask.promise;
  const pageTexts: string[] = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();

    const rows: Array<{ y: number; segments: Array<{ x: number; text: string }> }> = [];

    content.items.forEach((item: any) => {
      const text = typeof item.str === 'string' ? item.str : '';
      if (!text.trim()) {
        return;
      }

      const transform = item.transform || item.TM || [];
      const x = typeof transform[4] === 'number' ? transform[4] : 0;
      const y = typeof transform[5] === 'number' ? transform[5] : 0;
      const existingRow = rows.find((row) => Math.abs(row.y - y) < 3);

      if (existingRow) {
        existingRow.segments.push({ x, text });
      } else {
        rows.push({ y, segments: [{ x, text }] });
      }
    });

    const sortedRows = rows.sort((a, b) => b.y - a.y);
    const lineRows = sortedRows.map((row) => row.segments
      .sort((a, b) => a.x - b.x)
      .map((segment) => segment.text)
      .join(' ')
      .trim()
    ).filter(Boolean);

    const rowYs = sortedRows.map((row) => row.y);
    const yDiffs = rowYs
      .map((y, index) => (index < rowYs.length - 1 ? Math.abs(y - rowYs[index + 1]) : 0))
      .filter((diff) => diff > 0);
    const typicalSpacing = yDiffs.length > 0 ? Math.min(...yDiffs) : 12;
    const paragraphGap = typicalSpacing * 1.75;

    const paragraphs: string[] = [];
    let currentParagraph = lineRows[0] ?? '';

    for (let index = 1; index < lineRows.length; index += 1) {
      const gap = Math.abs(sortedRows[index - 1].y - sortedRows[index].y);
      const line = lineRows[index];

      if (gap > paragraphGap) {
        paragraphs.push(currentParagraph.trim());
        currentParagraph = line;
      } else {
        currentParagraph += currentParagraph ? ` ${line}` : line;
      }
    }

    if (currentParagraph.trim()) {
      paragraphs.push(currentParagraph.trim());
    }

    if (paragraphs.length > 0) {
      pageTexts.push(paragraphs.join('\n\n'));
    }
  }

  await pdf.destroy();
  return pageTexts.join('\n\n');
};

const parseDocx = async (file: File): Promise<string> => {
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.convertToHtml({ arrayBuffer });
  return htmlToPlainText(result.value || '');
};

const htmlToPlainText = (html: string): string => {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const lines: string[] = [];

  const getListIndex = (li: Element) => {
    const parent = li.parentElement;
    if (!parent) return 0;
    const items = Array.from(parent.children).filter((child) => child.tagName.toLowerCase() === 'li');
    return items.indexOf(li) + 1;
  };

  const visit = (element: Element, indent = 0) => {
    const tag = element.tagName.toLowerCase();

    if (tag === 'p' || tag === 'div') {
      const text = element.textContent?.trim();
      if (text) {
        lines.push(' '.repeat(indent * 2) + text);
      }
      return;
    }

    if (tag === 'br') {
      lines.push('');
      return;
    }

    if (tag === 'li') {
      const parentTag = element.parentElement?.tagName.toLowerCase();
      const marker = parentTag === 'ol' ? `${getListIndex(element)}.` : '-';
      const textParts = Array.from(element.childNodes)
        .filter((node) => node.nodeType === Node.TEXT_NODE || node.nodeType === Node.ELEMENT_NODE && ['strong', 'em', 'span', 'u', 'a', 'code'].includes((node as Element).tagName?.toLowerCase() ?? ''))
        .map((node) => node.textContent?.trim() ?? '')
        .filter(Boolean);
      const text = textParts.join(' ').trim();
      if (text) {
        lines.push(' '.repeat(indent * 2) + `${marker} ${text}`);
      }
      Array.from(element.children).forEach((child) => {
        if (child.tagName.toLowerCase() === 'ol' || child.tagName.toLowerCase() === 'ul') {
          visit(child as Element, indent + 1);
        }
      });
      return;
    }

    if (tag === 'ol' || tag === 'ul') {
      Array.from(element.children).forEach((child) => visit(child as Element, indent));
      return;
    }

    Array.from(element.children).forEach((child) => visit(child as Element, indent));
  };

  visit(doc.body, 0);
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
};
