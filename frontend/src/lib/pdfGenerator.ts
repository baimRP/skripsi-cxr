import { jsPDF } from 'jspdf';
import {
  formatDecimalId,
  type CXRClass,
  type GoogleUserProfile,
  type PredictResponse,
} from '../types';

export interface GeneratePdfReportParams {
  data: PredictResponse;
  caseCode: string;
  notes: string;
  operator: GoogleUserProfile | null;
}

function normalizeDataUrl(src?: string | null): string | null {
  if (!src) return null;
  if (src.startsWith('data:image/')) return src;
  return `data:image/png;base64,${src}`;
}

function detectImageFormat(dataUrl: string): 'PNG' | 'JPEG' {
  if (/^data:image\/jpe?g/i.test(dataUrl)) return 'JPEG';
  return 'PNG';
}

function getClassAccentRgb(cls: CXRClass | null): [number, number, number] {
  if (cls === 'Normal') return [43, 89, 69]; // #2b5945
  if (cls === 'Pneumonia') return [154, 103, 0]; // #9a6700
  if (cls === 'Tuberkulosis') return [255, 65, 54]; // #ff4136
  return [118, 118, 118];
}

function jetColorRgb(t: number): [number, number, number] {
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  const r = clamp(1.5 - Math.abs(4 * t - 3));
  const g = clamp(1.5 - Math.abs(4 * t - 2));
  const b = clamp(1.5 - Math.abs(4 * t - 1));
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

/**
 * Generates a crisp, vector-text A4 portrait clinical PDF report (no website logo)
 * as an `application/pdf` Blob ready to upload directly to Google Drive.
 */
export function generateClinicalReportPdfBlob({
  data,
  caseCode,
  notes,
  operator,
}: GeneratePdfReportParams): Blob {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 12;
  const contentWidth = pageWidth - margin * 2; // 186 mm
  const maxY = pageHeight - margin;
  let y = margin;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > maxY) {
      doc.addPage('a4', 'portrait');
      y = margin;
    }
  };

  const isCompare = data.mode === 'compare';
  const results = isCompare ? data.results : data.result ? [data.result] : [];
  const singleResult = !isCompare ? data.result : null;
  const consensus = isCompare ? data.consensus : null;

  const primaryClass: CXRClass | null = isCompare
    ? (consensus?.agreed_class ?? null)
    : (singleResult?.predicted_class ?? null);

  const primaryConfidence: number | null = isCompare
    ? (consensus?.highest_confidence_model.confidence ?? null)
    : (singleResult?.confidence ?? null);

  const layman = isCompare ? consensus?.layman_summary : singleResult?.layman_summary;

  const printedAt = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(new Date());

  // =========================================================================
  // 1. FORMAL A4 HEADER (NO LOGO)
  // =========================================================================
  const leftColW = 114;
  const rightX = margin + contentWidth;

  doc.setFillColor(43, 89, 69);
  doc.circle(margin + 1.2, y + 1.4, 1.0, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(43, 89, 69);
  doc.text('LAPORAN HASIL PENAPISAN AWAL RADIOGRAFI TORAKS (CXR)', margin + 4, y + 2.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(30, 33, 36);
  const titleLines = doc.splitTextToSize(
    'Sistem Klasifikasi CNN 3 Kelas & Visualisasi Grad-CAM',
    leftColW
  );
  doc.text(titleLines, margin, y + 7.5);
  const afterTitleY = y + 7.5 + (titleLines.length - 1) * 5.2 + 4.2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 108, 114);
  const modeText = isCompare
    ? `Mode Analisis: Komparasi 3 Arsitektur (VGG-16, ResNet-50, MobileNetV2) · Device ${data.device.toUpperCase()}`
    : `Mode Analisis: Model Tunggal (${singleResult?.model_name ?? ''}) · Device ${data.device.toUpperCase()}`;
  const modeLines = doc.splitTextToSize(modeText, leftColW);
  doc.text(modeLines, margin, afterTitleY);
  const leftBottomY = afterTitleY + (modeLines.length - 1) * 3.8 + 2;

  // Right metadata stack
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(100, 108, 114);
  const metaLines: string[] = [
    `Kode Kasus: ${caseCode || '-'}`,
    `Berkas: ${(data.filename || 'Citra CXR').slice(0, 34)}`,
    `Dimensi Asli: ${data.original_dimensions.width} x ${data.original_dimensions.height} px`,
    `Waktu Cetak: ${printedAt}`,
  ];
  if (operator) {
    metaLines.push(`Operator: ${operator.name}`);
    if (operator.email) {
      metaLines.push(operator.email);
    }
  }
  let metaY = y + 2.2;
  for (const line of metaLines) {
    doc.text(line, rightX, metaY, { align: 'right' });
    metaY += 3.5;
  }

  y = Math.max(leftBottomY, metaY) + 1.5;
  doc.setDrawColor(30, 33, 36);
  doc.setLineWidth(0.55);
  doc.line(margin, y, margin + contentWidth, y);
  y += 4;

  // =========================================================================
  // 2. RINGKASAN KLASIFIKASI, KONSENSUS & PENJELASAN AWAM
  // =========================================================================
  const summaryPad = 3.5;
  const innerW = contentWidth - summaryPad * 2;
  const explanationText = layman
    ? `${isCompare && consensus ? `${consensus.summary} ` : ''}${layman.explanation} ${layman.confidence_note}`
    : '';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  const expLines = explanationText ? doc.splitTextToSize(explanationText, innerW) : [];
  const nextStepText = layman ? `Saran Langkah Lanjut: ${layman.next_step}` : '';
  doc.setFontSize(7.8);
  const nextStepLines = nextStepText ? doc.splitTextToSize(nextStepText, innerW - 5) : [];

  const summaryHeaderH = 14.5;
  const laymanTitleH = layman ? 5.5 : 0;
  const expH = expLines.length * 3.8 + (expLines.length > 0 ? 2 : 0);
  const nextStepBoxH = nextStepLines.length > 0 ? nextStepLines.length * 3.6 + 4.5 : 0;
  const summaryBoxH =
    summaryPad + summaryHeaderH + laymanTitleH + expH + nextStepBoxH + summaryPad;

  ensureSpace(summaryBoxH);

  doc.setFillColor(247, 247, 247);
  doc.setDrawColor(170, 170, 170);
  doc.setLineWidth(0.25);
  doc.rect(margin, y, contentWidth, summaryBoxH, 'FD');

  // Top row inside summary box
  const sX = margin + summaryPad;
  let sY = y + summaryPad;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 108, 114);
  doc.text(
    isCompare ? 'STATUS KONSENSUS ANTAR-MODEL' : 'STATUS INDIKASI KELAS',
    sX,
    sY + 2.5
  );

  // Class badge
  const badgeText = primaryClass ?? 'Prediksi Berbeda Antar-Model';
  const [br, bg, bb] = getClassAccentRgb(primaryClass);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  const badgeTextW = doc.getTextWidth(badgeText);
  const badgeW = badgeTextW + 7;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(br, bg, bb);
  doc.setLineWidth(0.35);
  doc.rect(sX, sY + 4.5, badgeW, 6.8, 'FD');
  doc.setTextColor(30, 33, 36);
  doc.text(badgeText, sX + 3.5, sY + 9.1);

  if (isCompare && consensus) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 108, 114);
    doc.text(
      `(${consensus.agreement_count}/${consensus.total_models} model sepakat)`,
      sX + badgeW + 3,
      sY + 9.0
    );
  }

  // Right confidence value
  if (primaryConfidence !== null) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 108, 114);
    doc.text(
      isCompare ? 'Keyakinan Tertinggi' : 'Tingkat Keyakinan',
      margin + contentWidth - summaryPad,
      sY + 2.5,
      { align: 'right' }
    );
    doc.setFont('courier', 'bold');
    doc.setFontSize(14.5);
    doc.setTextColor(30, 33, 36);
    doc.text(
      `${formatDecimalId(primaryConfidence, 2)}%`,
      margin + contentWidth - summaryPad,
      sY + 10.2,
      { align: 'right' }
    );
  }

  // Divider line inside summary box
  sY += summaryHeaderH - 1.5;
  doc.setDrawColor(195, 195, 195);
  doc.setLineWidth(0.2);
  doc.line(sX, sY, margin + contentWidth - summaryPad, sY);
  sY += 3.5;

  if (layman) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.6);
    doc.setTextColor(30, 33, 36);
    doc.text(layman.title, sX, sY + 1.5);
    sY += laymanTitleH;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(55, 62, 68);
    doc.text(expLines, sX, sY + 1.2);
    sY += expH;

    if (nextStepLines.length > 0) {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(185, 185, 185);
      doc.setLineWidth(0.2);
      doc.rect(sX, sY, innerW, nextStepBoxH, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(30, 33, 36);
      doc.text(nextStepLines, sX + 2.5, sY + 3.8);
    }
  }

  y += summaryBoxH + 4.5;

  // =========================================================================
  // 3. VISUALISASI CITRA CXR ASLI & OVERLAY GRAD-CAM
  // =========================================================================
  const tileCount = 1 + results.length;
  const tileGap = 2.5;
  const tileW = (contentWidth - tileGap * (tileCount - 1)) / tileCount;
  const imgBoxH = isCompare ? 36 : 46;
  const tileHeaderH = 5.5;
  const tileFooterH = 5;
  const tileTotalH = tileHeaderH + imgBoxH + tileFooterH;
  const visualBlockH = 5 + tileTotalH + 7;

  ensureSpace(visualBlockH);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(30, 33, 36);
  doc.text('VISUALISASI CITRA CXR ASLI & PETA AKTIVASI GRAD-CAM', margin, y + 3);
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 108, 114);
  doc.text('Resolusi Masukan 224 x 224 RGB', margin + contentWidth, y + 3, { align: 'right' });
  y += 5;

  const drawVisualTile = (
    x: number,
    topY: number,
    headerLeft: string,
    headerRight: string,
    imgSrc: string | null,
    footerText: string
  ) => {
    // Dark optical tile body
    doc.setFillColor(13, 15, 17);
    doc.setDrawColor(170, 170, 170);
    doc.setLineWidth(0.25);
    doc.rect(x, topY, tileW, tileTotalH, 'FD');

    // Top dark caption strip
    doc.setFillColor(20, 23, 26);
    doc.rect(x, topY, tileW, tileHeaderH, 'F');
    doc.setFont('courier', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(255, 255, 255);
    doc.text(headerLeft.slice(0, 18), x + 1.8, topY + 3.8);
    if (headerRight) {
      doc.setFont('courier', 'normal');
      doc.setTextColor(190, 195, 200);
      doc.text(headerRight, x + tileW - 1.8, topY + 3.8, { align: 'right' });
    }

    // Embedded square CXR/Grad-CAM image centered inside optical frame
    const normalized = normalizeDataUrl(imgSrc);
    if (normalized) {
      try {
        const pad = 1.5;
        const size = Math.min(tileW - pad * 2, imgBoxH - pad * 2);
        const ix = x + (tileW - size) / 2;
        const iy = topY + tileHeaderH + (imgBoxH - size) / 2;
        doc.addImage(normalized, detectImageFormat(normalized), ix, iy, size, size);
      } catch {
        // Skip broken image gracefully
      }
    }

    // Bottom dark caption strip
    doc.setFillColor(20, 23, 26);
    doc.rect(x, topY + tileHeaderH + imgBoxH, tileW, tileFooterH, 'F');
    doc.setFont('courier', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(185, 190, 196);
    doc.text(footerText.slice(0, isCompare ? 26 : 44), x + 1.8, topY + tileHeaderH + imgBoxH + 3.4);
  };

  drawVisualTile(
    margin,
    y,
    'Citra CXR Asli',
    '224x224',
    data.original_image_base64,
    `${data.original_dimensions.width}x${data.original_dimensions.height} px`
  );

  results.forEach((item, idx) => {
    const tx = margin + (idx + 1) * (tileW + tileGap);
    drawVisualTile(
      tx,
      y,
      item.model_name,
      `${formatDecimalId(item.confidence, 1)}%`,
      item.gradcam_overlay_base64,
      `${item.predicted_class} · ${item.target_layer}`
    );
  });

  y += tileTotalH + 2.5;

  // Jet Colormap Legend Bar
  doc.setFont('courier', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 108, 114);
  const leftLabel = 'Rendah (0,00 · Biru)';
  const rightLabel = 'Tinggi (1,00 · Merah)';
  doc.text(leftLabel, margin, y + 2.4);
  doc.text(rightLabel, margin + contentWidth, y + 2.4, { align: 'right' });

  const barStartX = margin + 32;
  const barW = contentWidth - 65;
  const barSegments = 56;
  const segW = barW / barSegments;
  for (let i = 0; i < barSegments; i++) {
    const [r, g, b] = jetColorRgb(i / (barSegments - 1));
    doc.setFillColor(r, g, b);
    doc.rect(barStartX + i * segW, y + 0.4, segW + 0.15, 2.4, 'F');
  }
  doc.setDrawColor(170, 170, 170);
  doc.setLineWidth(0.2);
  doc.rect(barStartX, y + 0.4, barW, 2.4, 'S');

  y += 7;

  // =========================================================================
  // 4. TABEL PROBABILITAS SOFTMAX & METRIK KOMPUTASI (100% FIT 186mm A4)
  // =========================================================================
  const tableHeaderH = 7;
  const tableRowH = 9.5;
  const tableTotalH = 5 + tableHeaderH + results.length * tableRowH;
  ensureSpace(tableTotalH);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(30, 33, 36);
  doc.text('TABEL PROBABILITAS SOFTMAX & METRIK KOMPUTASI ARSITEKTUR', margin, y + 3);
  y += 5;

  const cols: Array<{ label: string; w: number; align: 'left' | 'right' }> = [
    { label: 'ARSITEKTUR', w: 36, align: 'left' },
    { label: 'PREDIKSI', w: 24, align: 'left' },
    { label: 'NORMAL', w: 18, align: 'right' },
    { label: 'PNEUMONIA', w: 20, align: 'right' },
    { label: 'TB', w: 18, align: 'right' },
    { label: 'LATENSI', w: 24, align: 'right' },
    { label: 'PARAMETER', w: 22, align: 'right' },
    { label: 'BOBOT', w: 24, align: 'right' },
  ];

  // Header row
  doc.setFillColor(243, 243, 243);
  doc.setDrawColor(170, 170, 170);
  doc.setLineWidth(0.25);
  let cx = margin;
  for (const col of cols) {
    doc.rect(cx, y, col.w, tableHeaderH, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(55, 62, 68);
    if (col.align === 'right') {
      doc.text(col.label, cx + col.w - 1.8, y + 4.5, { align: 'right' });
    } else {
      doc.text(col.label, cx + 1.8, y + 4.5);
    }
    cx += col.w;
  }
  y += tableHeaderH;

  // Data rows
  for (const item of results) {
    cx = margin;
    const rowCells = [
      { primary: item.model_name, secondary: item.paradigm },
      { primary: item.predicted_class, isBadge: true },
      { primary: `${formatDecimalId(item.probabilities.Normal, 2)}%`, mono: true },
      { primary: `${formatDecimalId(item.probabilities.Pneumonia, 2)}%`, mono: true },
      { primary: `${formatDecimalId(item.probabilities.Tuberkulosis, 2)}%`, mono: true },
      { primary: `${formatDecimalId(item.latency_ms, 2)} ms`, mono: true, accent: true },
      { primary: `${formatDecimalId(item.num_parameters_millions, 2)}M`, mono: true },
      { primary: `${formatDecimalId(item.model_size_mb, 2)} MB`, mono: true },
    ];

    rowCells.forEach((cell, cIdx) => {
      const col = cols[cIdx];
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(180, 180, 180);
      doc.setLineWidth(0.2);
      doc.rect(cx, y, col.w, tableRowH, 'FD');

      if (cell.secondary) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.6);
        doc.setTextColor(30, 33, 36);
        doc.text(cell.primary, cx + 1.8, y + 4.1);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.1);
        doc.setTextColor(115, 120, 125);
        doc.text(cell.secondary.slice(0, 26), cx + 1.8, y + 7.6);
      } else if (cell.isBadge) {
        const [r, g, b] = getClassAccentRgb(item.predicted_class);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.2);
        doc.setTextColor(r, g, b);
        doc.text(cell.primary, cx + 1.8, y + 5.7);
      } else {
        doc.setFont(cell.mono ? 'courier' : 'helvetica', cell.accent ? 'bold' : 'normal');
        doc.setFontSize(7.4);
        if (cell.accent) {
          doc.setTextColor(43, 89, 69);
        } else {
          doc.setTextColor(30, 33, 36);
        }
        doc.text(cell.primary, cx + col.w - 1.8, y + 5.7, { align: 'right' });
      }
      cx += col.w;
    });
    y += tableRowH;
  }

  y += 4.5;

  // =========================================================================
  // 5. VISUALISASI TRADE-OFF KOMPUTASI (KHUSUS KOMPARASI 3 MODEL)
  // =========================================================================
  if (results.length > 1) {
    const tradeOffH = 38;
    ensureSpace(tradeOffH);

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(170, 170, 170);
    doc.setLineWidth(0.25);
    doc.rect(margin, y, contentWidth, tradeOffH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(30, 33, 36);
    doc.text(
      'VISUALISASI TRADE-OFF KOMPUTASI (KECEPATAN INFERENSI & BOBOT MEMORI)',
      margin + 3.5,
      y + 5
    );

    const maxLatency = Math.max(...results.map((r) => r.latency_ms), 1);
    const maxSizeMb = Math.max(...results.map((r) => r.model_size_mb), 1);
    const sortedBySpeed = [...results].sort((a, b) => a.latency_ms - b.latency_ms);
    const sortedByMemory = [...results].sort((a, b) => a.model_size_mb - b.model_size_mb);
    const fastestKey = sortedBySpeed[0].model_key;
    const lightestKey = sortedByMemory[0].model_key;

    const halfW = (contentWidth - 13) / 2;
    const leftChartX = margin + 3.5;
    const rightChartX = margin + 3.5 + halfW + 6;

    // Left: Speed
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(70, 76, 82);
    doc.text('Kecepatan Inferensi (ms · lebih rendah lebih cepat)', leftChartX, y + 10.5);

    let sy = y + 15;
    for (const item of sortedBySpeed) {
      const isFast = item.model_key === fastestKey;
      const pct = Math.max(0.06, item.latency_ms / maxLatency);
      doc.setFont('helvetica', isFast ? 'bold' : 'normal');
      doc.setFontSize(7);
      doc.setTextColor(isFast ? 43 : 55, isFast ? 89 : 62, isFast ? 69 : 68);
      doc.text(`${item.model_name}${isFast ? ' (Tercepat)' : ''}`, leftChartX, sy);
      doc.setFont('courier', 'bold');
      doc.text(`${formatDecimalId(item.latency_ms, 2)} ms`, leftChartX + halfW, sy, {
        align: 'right',
      });

      doc.setFillColor(229, 229, 229);
      doc.rect(leftChartX, sy + 1.3, halfW, 2.2, 'F');
      if (isFast) {
        doc.setFillColor(43, 89, 69);
      } else {
        doc.setFillColor(160, 165, 170);
      }
      doc.rect(leftChartX, sy + 1.3, halfW * pct, 2.2, 'F');
      sy += 7.2;
    }

    // Right: Memory
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(70, 76, 82);
    doc.text('Bobot Memori (MB) & Parameter', rightChartX, y + 10.5);

    let my = y + 15;
    for (const item of sortedByMemory) {
      const isLight = item.model_key === lightestKey;
      const pct = Math.max(0.04, item.model_size_mb / maxSizeMb);
      doc.setFont('helvetica', isLight ? 'bold' : 'normal');
      doc.setFontSize(7);
      doc.setTextColor(isLight ? 30 : 55, isLight ? 33 : 62, isLight ? 36 : 68);
      doc.text(`${item.model_name}${isLight ? ' (Paling Ringan)' : ''}`, rightChartX, my);
      doc.setFont('courier', 'bold');
      doc.text(
        `${formatDecimalId(item.model_size_mb, 2)} MB (${formatDecimalId(item.num_parameters_millions, 2)}M)`,
        rightChartX + halfW,
        my,
        { align: 'right' }
      );

      doc.setFillColor(229, 229, 229);
      doc.rect(rightChartX, my + 1.3, halfW, 2.2, 'F');
      if (isLight) {
        doc.setFillColor(30, 33, 36);
      } else {
        doc.setFillColor(160, 165, 170);
      }
      doc.rect(rightChartX, my + 1.3, halfW * pct, 2.2, 'F');
      my += 7.2;
    }

    y += tradeOffH + 4;
  }

  // =========================================================================
  // 6. CATATAN KLINIS KASUS & DISCLAIMER MEDIS RESMI
  // =========================================================================
  if (notes.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    const noteLines = doc.splitTextToSize(notes.trim(), contentWidth - 7);
    const noteBoxH = 6.5 + noteLines.length * 3.6 + 2.5;
    ensureSpace(noteBoxH);

    doc.setFillColor(247, 247, 247);
    doc.setDrawColor(170, 170, 170);
    doc.setLineWidth(0.25);
    doc.rect(margin, y, contentWidth, noteBoxH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(55, 62, 68);
    doc.text('CATATAN KLINIS KASUS', margin + 3.5, y + 4.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(30, 33, 36);
    doc.text(noteLines, margin + 3.5, y + 8.5);
    y += noteBoxH + 3;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  const disclaimerText = `Disclaimer Medis Resmi: ${data.disclaimer}`;
  const disclaimerLines = doc.splitTextToSize(disclaimerText, contentWidth - 7);
  const disclaimerBoxH = disclaimerLines.length * 3.5 + 5;
  ensureSpace(disclaimerBoxH);

  doc.setFillColor(247, 247, 247);
  doc.setDrawColor(170, 170, 170);
  doc.setLineWidth(0.25);
  doc.rect(margin, y, contentWidth, disclaimerBoxH, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(55, 62, 68);
  doc.text(disclaimerLines, margin + 3.5, y + 4.3);

  return doc.output('blob');
}
