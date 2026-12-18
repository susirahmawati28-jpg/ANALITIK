import type {
  DecisionAlternative,
  EvaluationCriterion,
  EvaluationResult,
  SawMatrixRow,
  SawRankedAlternative,
} from '../types/decisiondesk';

/**
 * Menghitung keputusan multi-kriteria menggunakan metode Simple Additive Weighting (SAW):
 * - Kriteria Benefit: r_ij = x_ij / max(x_j)
 * - Kriteria Cost:    r_ij = min(x_j) / x_ij
 * - Skor Akhir:       V_i  = sum(w_j * r_ij), dengan sum(w_j) = 1 (100%)
 *
 * Tidak pernah mengarang nilai kosong secara diam-diam.
 */
export function calculateSaw(
  alternatives: DecisionAlternative[],
  criteria: EvaluationCriterion[],
): Omit<EvaluationResult, 'id' | 'ownerUid' | 'caseId' | 'createdAt' | 'updatedAt'> {
  const validationErrors: string[] = [];

  if (alternatives.length < 2) {
    validationErrors.push('Minimal diperlukan 2 alternatif strategi untuk melakukan perbandingan SAW.');
  }
  if (criteria.length === 0) {
    validationErrors.push('Minimal diperlukan 1 kriteria penilaian.');
  }

  const totalWeight = criteria.reduce((sum, c) => sum + (Number.isFinite(c.weight) ? c.weight : 0), 0);
  if (Math.abs(totalWeight - 100) > 0.01) {
    validationErrors.push(
      `Total bobot kriteria saat ini ${totalWeight.toFixed(1)}%. Total bobot harus tepat 100% sebelum peringkat dihitung.`,
    );
  }

  for (const c of criteria) {
    if (!Number.isFinite(c.weight) || c.weight <= 0) {
      validationErrors.push(`Bobot kriteria "${c.name}" harus lebih besar dari 0%.`);
    }
  }

  const decisionMatrix: SawMatrixRow[] = alternatives.map((alt) => {
    const values: Record<string, number | null> = {};
    for (const c of criteria) {
      const raw = alt.criteriaScores?.[c.id];
      if (raw === null || raw === undefined || Number.isNaN(Number(raw))) {
        values[c.id] = null;
        validationErrors.push(
          `Nilai untuk alternatif "${alt.title}" pada kriteria "${c.name}" masih kosong. Lengkapi nilai terlebih dahulu.`,
        );
      } else {
        const num = Number(raw);
        values[c.id] = num;
        if (c.type === 'cost' && num <= 0) {
          validationErrors.push(
            `Kriteria biaya (Cost) "${c.name}" pada "${alt.title}" bernilai ${num}. Nilai Cost harus > 0 agar pembagian min(xij)/xij valid.`,
          );
        }
        if (c.type === 'benefit' && num < 0) {
          validationErrors.push(
            `Kriteria manfaat (Benefit) "${c.name}" pada "${alt.title}" tidak boleh negatif (${num}).`,
          );
        }
      }
    }
    return {
      alternativeId: alt.id || alt.title,
      alternativeTitle: alt.title,
      values,
    };
  });

  // Hitung max / min per kriteria
  const columnExtrema: Record<string, { min: number; max: number }> = {};
  for (const c of criteria) {
    const nums = decisionMatrix
      .map((row) => row.values[c.id])
      .filter((v): v is number => v !== null && Number.isFinite(v));

    if (nums.length === 0) {
      columnExtrema[c.id] = { min: 0, max: 0 };
      continue;
    }

    const maxVal = Math.max(...nums);
    const minVal = Math.min(...nums);
    columnExtrema[c.id] = { min: minVal, max: maxVal };

    if (c.type === 'benefit' && maxVal <= 0) {
      validationErrors.push(
        `Nilai maksimum pada kriteria Benefit "${c.name}" adalah ${maxVal}. Minimal satu alternatif harus bernilai > 0.`,
      );
    }
  }

  if (validationErrors.length > 0) {
    return {
      decisionMatrix,
      normalizedMatrix: [],
      rankedAlternatives: [],
      explanation:
        'Perhitungan SAW belum dapat diselesaikan karena terdapat validasi bobot atau nilai matriks yang belum terpenuhi.',
      isValid: false,
      validationErrors,
    };
  }

  // Normalisasi Matriks (rij)
  const normalizedMatrix: SawMatrixRow[] = decisionMatrix.map((row) => {
    const normalizedValues: Record<string, number | null> = {};
    for (const c of criteria) {
      const xij = row.values[c.id] as number;
      const { min, max } = columnExtrema[c.id];
      const rij = c.type === 'benefit' ? xij / max : min / xij;
      normalizedValues[c.id] = Number(rij.toFixed(4));
    }
    return {
      alternativeId: row.alternativeId,
      alternativeTitle: row.alternativeTitle,
      values: normalizedValues,
    };
  });

  // Skor Akhir Vi = Sum(wj * rij)
  const scored: Omit<SawRankedAlternative, 'rank'>[] = normalizedMatrix.map((normRow) => {
    let total = 0;
    const weightedContributions: Record<string, number> = {};
    for (const c of criteria) {
      const wj = c.weight / 100;
      const rij = normRow.values[c.id] ?? 0;
      const contrib = wj * rij;
      weightedContributions[c.id] = Number(contrib.toFixed(4));
      total += contrib;
    }
    return {
      alternativeId: normRow.alternativeId,
      alternativeTitle: normRow.alternativeTitle,
      finalScore: Number(total.toFixed(4)),
      weightedContributions,
    };
  });

  scored.sort((a, b) => b.finalScore - a.finalScore);

  const rankedAlternatives: SawRankedAlternative[] = scored.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));

  const winner = rankedAlternatives[0];
  const runnerUp = rankedAlternatives[1];
  const topCriteria = [...criteria].sort((a, b) => b.weight - a.weight)[0];

  const explanation = winner
    ? `Berdasarkan metode Simple Additive Weighting (SAW) dengan total bobot 100%, alternatif "${winner.alternativeTitle}" menempati peringkat #1 dengan skor akhir ${winner.finalScore.toFixed(4)}${
        runnerUp
          ? `, unggul ${(winner.finalScore - runnerUp.finalScore).toFixed(4)} poin di atas "${runnerUp.alternativeTitle}" (${runnerUp.finalScore.toFixed(4)})`
          : ''
      }. Faktor penentu terbesar berasal dari kriteria berbobot tertinggi "${topCriteria?.name ?? '-'}" (${topCriteria?.weight ?? 0}%).`
    : 'Belum ada alternatif yang dapat diperingkatkan.';

  return {
    decisionMatrix,
    normalizedMatrix,
    rankedAlternatives,
    explanation,
    isValid: true,
    validationErrors: [],
  };
}
