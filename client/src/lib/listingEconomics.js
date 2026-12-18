export function round2(n) {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

export function fmtINR(value) {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

/**
 * Real-market marketplace profit & recommended price engine:
 * - Meesho Supplier Panel model (buyer pays customer shipping on top -> shipDeductedFromSeller = false,
 *   0% commission, Seller bears Reverse Return Fee on Customer Returns + Packing waste on RTO/DTO).
 * - Flipkart / Amazon / Free-Delivery model (forward shipping + 18% GST deducted from seller settlement).
 */
export function evaluateListingEconomics({
  sellingPrice,
  wCost,
  tagCost,
  packCost,
  gstRate,
  commRate,
  forwardShipFee,
  shipDeductedFromSeller,
  rtoPct,
  dtoPct,
  reverseReturnFee,
  adSpendPerOrder = 0,
  closingFee = 0,
}) {
  const feeGst = 1.18;
  const garmentUnit = round2(wCost + tagCost);
  const baseUnitCost = round2(garmentUnit + packCost);
  const gstShare = gstRate / (100 + gstRate);
  const commShareWithGst = (commRate / 100) * feeGst;
  const closingFeeWithGst = round2(Math.max(0, Number(closingFee) || 0) * feeGst);
  const shipDeductWithGst = shipDeductedFromSeller ? round2(forwardShipFee * feeGst) : 0;

  const sp = Math.max(0, Number(sellingPrice) || 0);
  const commFeeWithGst = round2(sp * commShareWithGst);
  const totalSellerFees = round2(commFeeWithGst + closingFeeWithGst + shipDeductWithGst);
  const bankPayoutDelivered = round2(sp - totalSellerFees);
  const gstDeduction = round2(sp * gstShare);
  const deliveredProfit = round2(bankPayoutDelivered - gstDeduction - baseUnitCost);

  const safeRto = Math.max(0, Math.min(60, Number(rtoPct) || 0)) / 100;
  const safeDto = Math.max(0, Math.min(60, Number(dtoPct) || 0)) / 100;
  const deliveredShare = Math.max(0.15, 1 - safeRto - safeDto);

  // Real return leakage per dispatched order:
  // RTO: loses packing + (forward ship if seller bears it)
  // Customer Return (DTO): loses packing + reverse return fee (already incl. GST on panel)
  const rtoLossEach = round2(packCost + (shipDeductedFromSeller ? shipDeductWithGst : 0));
  const dtoLossEach = round2(packCost + reverseReturnFee);
  const avgReturnLossPerOrder = round2(safeRto * rtoLossEach + safeDto * dtoLossEach);

  const trueProfitPerOrder = round2(
    deliveredShare * deliveredProfit - avgReturnLossPerOrder - adSpendPerOrder
  );
  const trueMarginPct = sp > 0 ? round2((trueProfitPerOrder / sp) * 100) : 0;
  const customerAppPrice = shipDeductedFromSeller ? sp : round2(sp + forwardShipFee);

  return {
    sellingPrice: sp,
    customerAppPrice,
    baseUnitCost,
    totalSellerFees,
    closingFeeWithGst,
    shipDeductWithGst,
    bankPayoutDelivered,
    gstDeduction,
    deliveredProfit,
    deliveredSharePct: round2(deliveredShare * 100),
    avgReturnLossPerOrder,
    trueProfitPerOrder,
    trueMarginPct,
  };
}

export function solveRecommendedPrice({
  wCost,
  tagCost,
  packCost,
  gstRate,
  commRate,
  forwardShipFee,
  shipDeductedFromSeller,
  rtoPct,
  dtoPct,
  reverseReturnFee,
  targetMarginPct,
  adSpendPerOrder = 0,
  closingFee = 0,
}) {
  const feeGst = 1.18;
  const baseUnitCost = round2(wCost + tagCost + packCost);
  const gstShare = gstRate / (100 + gstRate);
  const commShareWithGst = (commRate / 100) * feeGst;
  const closingFeeWithGst = round2(Math.max(0, Number(closingFee) || 0) * feeGst);
  const shipDeductWithGst = shipDeductedFromSeller ? round2(forwardShipFee * feeGst) : 0;

  const safeRto = Math.max(0, Math.min(60, Number(rtoPct) || 0)) / 100;
  const safeDto = Math.max(0, Math.min(60, Number(dtoPct) || 0)) / 100;
  const deliveredShare = Math.max(0.15, 1 - safeRto - safeDto);

  const rtoLossEach = round2(packCost + (shipDeductedFromSeller ? shipDeductWithGst : 0));
  const dtoLossEach = round2(packCost + reverseReturnFee);
  const avgReturnLossPerOrder = round2(safeRto * rtoLossEach + safeDto * dtoLossEach);

  // Solve: deliveredShare * (P * (1 - commShare - gstShare) - closingFeeWithGst - shipDeductWithGst - baseUnitCost) - avgReturnLoss - adSpend = P * (targetMargin/100)
  const netRevenueFactorPerOrder = deliveredShare * (1 - commShareWithGst - gstShare);
  const marginShare = Math.max(0, Math.min(65, Number(targetMarginPct) || 0)) / 100;
  const denom = Math.max(0.08, netRevenueFactorPerOrder - marginShare);
  const fixedBurden =
    deliveredShare * (baseUnitCost + closingFeeWithGst + shipDeductWithGst) +
    avgReturnLossPerOrder +
    adSpendPerOrder;

  return {
    recommendedPrice: Math.ceil(fixedBurden / denom),
    denomUncapped: netRevenueFactorPerOrder - marginShare,
  };
}
