import { useEffect, useMemo, useState } from 'react';
import { Calculator, Image as ImageIcon, Layers } from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';
import InfoTooltip from '../ui/InfoTooltip';
import {
  evaluateListingEconomics,
  fmtINR,
  solveRecommendedPrice,
} from '../../lib/listingEconomics';
import MeeshoStrategyModal from './MeeshoStrategyModal';

const PLATFORMS = [
  { id: 'Meesho', defaultComm: 0, defaultClosingFee: 0, defaultShipDeducted: false, defaultShipFee: 61, hintKey: 'dashboard.calcTipMeesho' },
  { id: 'Flipkart', defaultComm: 0, defaultClosingFee: 18, defaultShipDeducted: true, defaultShipFee: 65, hintKey: 'dashboard.calcTipFlipkart' },
  { id: 'Amazon', defaultComm: 15, defaultClosingFee: 20, defaultShipDeducted: true, defaultShipFee: 65, hintKey: 'dashboard.calcTipAmazon' },
];

const MEESHO_SLABS = {
  '0-250g': { label: '0–250g (Light)', tight: 48, loose: 65, returnFee: 135 },
  '250-500g': { label: '250–500g (Track Pant)', tight: 61, loose: 79, returnFee: 155 },
  '500g-1kg': { label: '500g–1kg (Combo/Heavy)', tight: 86, loose: 105, returnFee: 185 },
};

export default function ListingPriceCalculator({ calculatorDefaults }) {
  const { t, tEnum } = useLanguage();
  const defaultBuf = calculatorDefaults?.defaultBufferSettings || {
    packagingCostPerOrder: 7.5,
    returnBufferPct: 12,
    targetMarginPct: 20,
  };
  const products = useMemo(() => calculatorDefaults?.products || [], [calculatorDefaults]);
  const recipes = useMemo(() => calculatorDefaults?.recipes || [], [calculatorDefaults]);
  const platformPackagingCost = useMemo(
    () => calculatorDefaults?.platformPackagingCost || {},
    [calculatorDefaults]
  );

  const [platform, setPlatform] = useState('Meesho');
  const [selectedVariantKey, setSelectedVariantKey] = useState('custom');
  const [wholesaleCost, setWholesaleCost] = useState('170');
  const [extraTagCost, setExtraTagCost] = useState('0');
  const [packingCost, setPackingCost] = useState(
    String(platformPackagingCost.Meesho ?? defaultBuf.packagingCostPerOrder ?? 7.5)
  );
  const [gstPct, setGstPct] = useState('5');
  const [commissionPct, setCommissionPct] = useState('0');
  const [closingFee, setClosingFee] = useState('0');
  const [fixedShipFee, setFixedShipFee] = useState('61');
  const [shipDeducted, setShipDeducted] = useState(false); // false = Meesho Supplier Price (customer sees +ship)
  const [rtoPct, setRtoPct] = useState(String(defaultBuf.returnBufferPct ?? 12));
  const [dtoPct, setDtoPct] = useState('8'); // Customer return %
  const [reverseReturnFee, setReverseReturnFee] = useState('155');
  const [targetMarginPct, setTargetMarginPct] = useState(String(defaultBuf.targetMarginPct ?? 20));

  const [weightSlab, setWeightSlab] = useState('250-500g');
  const [imageMode, setImageMode] = useState('tight');
  const [strategyModal, setStrategyModal] = useState({ open: false, tab: 'ladder' });

  const variantOptions = useMemo(() => {
    const list = [];
    for (const p of products) {
      for (const v of p.variants || []) {
        list.push({
          key: `${p._id}:${v._id}`,
          label: `${p.title} (${v.color} • ${v.size})`,
          costPrice: Number(v.costPrice) || 0,
          extraTagPackingCost: Number(p.extraTagPackingCost) || 0,
          gstPct: Number(p.gstPct ?? 5),
        });
      }
    }
    return list;
  }, [products]);

  useEffect(() => {
    const platRecipes = recipes.filter((r) => r.platform === platform);
    const chosen = platRecipes.find((r) => r.isDefaultForPlatform) || platRecipes[0];
    if (chosen) {
      setPackingCost(String(chosen.totalPackagingCostPerOrder ?? 0));
    } else if (platformPackagingCost[platform] !== undefined) {
      setPackingCost(String(platformPackagingCost[platform]));
    } else {
      setPackingCost(String(defaultBuf.packagingCostPerOrder ?? 7.5));
    }
  }, [platform, recipes, platformPackagingCost, defaultBuf.packagingCostPerOrder]);

  const handlePlatformChange = (platObj) => {
    setPlatform(platObj.id);
    setCommissionPct(String(platObj.defaultComm));
    setClosingFee(String(platObj.defaultClosingFee ?? 0));
    setShipDeducted(platObj.defaultShipDeducted);
    if (platObj.id === 'Meesho') {
      const slab = MEESHO_SLABS[weightSlab] || MEESHO_SLABS['250-500g'];
      setFixedShipFee(String(slab[imageMode]));
      setReverseReturnFee(String(slab.returnFee));
    } else {
      setFixedShipFee(String(platObj.defaultShipFee));
    }
  };

  const handleMeeshoPreset = (nextSlab, nextImgMode) => {
    setWeightSlab(nextSlab);
    setImageMode(nextImgMode);
    const slabObj = MEESHO_SLABS[nextSlab] || MEESHO_SLABS['250-500g'];
    setFixedShipFee(String(slabObj[nextImgMode]));
    setReverseReturnFee(String(slabObj.returnFee));
  };

  const handleVariantPick = (key) => {
    setSelectedVariantKey(key);
    if (key === 'custom') return;
    const found = variantOptions.find((v) => v.key === key);
    if (found) {
      setWholesaleCost(String(found.costPrice));
      setExtraTagCost(String(found.extraTagPackingCost || 0));
      setGstPct(String(found.gstPct));
    }
  };

  const wCost = Math.max(0, Number(wholesaleCost) || 0);
  const tagCost = Math.max(0, Number(extraTagCost) || 0);
  const pCost = Math.max(0, Number(packingCost) || 0);
  const gstRate = Math.max(0, Number(gstPct) || 0);
  const commRate = Math.max(0, Math.min(80, Number(commissionPct) || 0));
  const closingFeeNum = Math.max(0, Number(closingFee) || 0);
  const fwdShipFee = Math.max(0, Number(fixedShipFee) || 0);
  const rtoRate = Math.max(0, Math.min(60, Number(rtoPct) || 0));
  const dtoRate = Math.max(0, Math.min(60, Number(dtoPct) || 0));
  const revFee = Math.max(0, Number(reverseReturnFee) || 0);
  const marginRate = Math.max(0, Math.min(65, Number(targetMarginPct) || 0));

  const solvedMain = solveRecommendedPrice({
    wCost,
    tagCost,
    packCost: pCost,
    gstRate,
    commRate,
    closingFee: closingFeeNum,
    forwardShipFee: fwdShipFee,
    shipDeductedFromSeller: shipDeducted,
    rtoPct: rtoRate,
    dtoPct: dtoRate,
    reverseReturnFee: revFee,
    targetMarginPct: marginRate,
  });

  const mainEval = evaluateListingEconomics({
    sellingPrice: solvedMain.recommendedPrice,
    wCost,
    tagCost,
    packCost: pCost,
    gstRate,
    commRate,
    closingFee: closingFeeNum,
    forwardShipFee: fwdShipFee,
    shipDeductedFromSeller: shipDeducted,
    rtoPct: rtoRate,
    dtoPct: dtoRate,
    reverseReturnFee: revFee,
  });

  // WDRP (Wrong/Defective Return Only): buyer waives casual size/mind returns -> DTO drops to ~2%
  const wdrpSolved = solveRecommendedPrice({
    wCost,
    tagCost,
    packCost: pCost,
    gstRate,
    commRate,
    closingFee: closingFeeNum,
    forwardShipFee: fwdShipFee,
    shipDeductedFromSeller: shipDeducted,
    rtoPct: rtoRate,
    dtoPct: Math.min(2, dtoRate),
    reverseReturnFee: revFee,
    targetMarginPct: Math.max(8, Math.min(12, marginRate - 3)),
  });

  const activePlatMeta = PLATFORMS.find((p) => p.id === platform) || PLATFORMS[0];
  const currentSlabMeta = MEESHO_SLABS[weightSlab] || MEESHO_SLABS['250-500g'];

  const inputCls =
    'mt-1 block w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2 py-1.5 text-xs font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/15';

  return (
    <section className="flex h-full flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-bold text-slate-900 flex items-center gap-1.5">
              <Calculator className="h-4 w-4 text-emerald-600 shrink-0" />
              {t('dashboard.calculatorTitle')}
            </h3>
            <p className="text-xs text-slate-500">{t('dashboard.calculatorSub')}</p>
          </div>
        </div>

        {/* Platform Switcher */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-slate-50 p-1">
            {PLATFORMS.map((plat) => (
              <button
                key={plat.id}
                type="button"
                onClick={() => handlePlatformChange(plat)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  platform === plat.id
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tEnum('platform', plat.id)}
              </button>
            ))}
          </div>
          <span className="text-[11px] font-medium text-slate-500">
            {t(activePlatMeta.hintKey)}
          </span>
        </div>

        {/* Meesho Real Shipping & Supplier Panel Model Switch */}
        {platform === 'Meesho' && (
          <div className="mt-2.5 rounded-xl border border-slate-200/90 bg-slate-50/70 p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <select
                value={weightSlab}
                onChange={(e) => handleMeeshoPreset(e.target.value, imageMode)}
                aria-label="Meesho Weight Slab"
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
              >
                {Object.entries(MEESHO_SLABS).map(([key, val]) => (
                  <option key={key} value={key}>
                    {val.label}
                  </option>
                ))}
              </select>

              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[10.5px] font-semibold">
                <button
                  type="button"
                  onClick={() => handleMeeshoPreset(weightSlab, 'tight')}
                  className={`rounded-md px-2 py-0.5 transition-colors ${
                    imageMode === 'tight'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Opt Img (₹{currentSlabMeta.tight})
                </button>
                <button
                  type="button"
                  onClick={() => handleMeeshoPreset(weightSlab, 'loose')}
                  className={`rounded-md px-2 py-0.5 transition-colors ${
                    imageMode === 'loose'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Normal (₹{currentSlabMeta.loose})
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-white p-0.5 text-[10.5px] font-semibold">
              <button
                type="button"
                onClick={() => setShipDeducted(false)}
                className={`rounded-md px-2 py-1 transition-colors ${
                  !shipDeducted
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Meesho Price (+Buyer Ship)
              </button>
              <button
                type="button"
                onClick={() => setShipDeducted(true)}
                className={`rounded-md px-2 py-1 transition-colors ${
                  shipDeducted
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Free Delivery (You Bear Ship)
              </button>
            </div>
          </div>
        )}

        {/* Compact Form Grid */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="col-span-3">
            <select
              value={selectedVariantKey}
              onChange={(e) => handleVariantPick(e.target.value)}
              aria-label={t('dashboard.pickDesignAria')}
              className="block w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-emerald-600 focus:bg-white focus:outline-none"
            >
              <option value="custom">{t('dashboard.customCostEntry')}</option>
              {variantOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label} (₹{opt.costPrice}
                  {opt.extraTagPackingCost > 0 ? `+₹${opt.extraTagPackingCost}` : ''})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10.5px] font-semibold text-slate-500">
              {t('dashboard.costLabel')}
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={wholesaleCost}
              onChange={(e) => setWholesaleCost(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-semibold text-slate-500">
              {t('dashboard.tagCostLabel')}
            </label>
            <input
              type="number"
              min="0"
              step="0.5"
              value={extraTagCost}
              onChange={(e) => setExtraTagCost(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-slate-500">
              <span>{t('dashboard.packLabel')}</span>
              <InfoTooltip text={t('tooltips.packCost')} />
            </label>
            <input
              type="number"
              min="0"
              step="0.5"
              value={packingCost}
              onChange={(e) => setPackingCost(e.target.value)}
              className={inputCls}
            />
          </div>

          <div>
            <label className="block text-[10.5px] font-semibold text-slate-500">
              {t('dashboard.commPctLabel')}
            </label>
            <input
              type="number"
              min="0"
              max="80"
              step="0.5"
              value={commissionPct}
              onChange={(e) => setCommissionPct(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-semibold text-slate-500">
              {platform === 'Meesho' && !shipDeducted ? 'Buyer Ship (₹)' : t('dashboard.fixedShipFeeLabel')}
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={fixedShipFee}
              onChange={(e) => setFixedShipFee(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-slate-500">
              <span>{t('dashboard.gstPctLabel')}</span>
              <InfoTooltip text={t('tooltips.gst')} />
            </label>
            <input
              type="number"
              min="0"
              max="28"
              step="0.5"
              value={gstPct}
              onChange={(e) => setGstPct(e.target.value)}
              className={inputCls}
            />
          </div>

          <div>
            <label className="block text-[10.5px] font-semibold text-slate-500">
              RTO % (₹0 fee)
            </label>
            <input
              type="number"
              min="0"
              max="60"
              step="1"
              value={rtoPct}
              onChange={(e) => setRtoPct(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-semibold text-slate-500">
              Cust Ret % (DTO)
            </label>
            <input
              type="number"
              min="0"
              max="60"
              step="1"
              value={dtoPct}
              onChange={(e) => setDtoPct(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-semibold text-slate-500">
              DTO Fee (₹)
            </label>
            <input
              type="number"
              min="0"
              step="5"
              value={reverseReturnFee}
              onChange={(e) => setReverseReturnFee(e.target.value)}
              className={inputCls}
            />
          </div>

          <div>
            <label className="block text-[10.5px] font-semibold text-slate-500">
              Closing Fee (₹)
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={closingFee}
              onChange={(e) => setClosingFee(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-semibold text-slate-500">
              {t('dashboard.marginPctLabel')}
            </label>
            <input
              type="number"
              min="0"
              max="65"
              step="1"
              value={targetMarginPct}
              onChange={(e) => setTargetMarginPct(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="flex flex-col justify-end pb-1.5 text-right tabular-nums">
            <span className="text-[10px] font-semibold text-slate-400">
              {t('dashboard.readyCostShort')}
            </span>
            <span className="text-xs font-bold text-slate-800">{fmtINR(mainEval.baseUnitCost)}</span>
          </div>
        </div>
      </div>

      {/* Real-Market Result Summary */}
      <div className="mt-4 rounded-xl border border-slate-200/90 bg-slate-50/80 p-3.5 tabular-nums space-y-1.5">
        <div className="flex items-baseline justify-between gap-2 flex-wrap">
          <span className="text-xs font-semibold text-slate-600">
            {platform === 'Meesho' && !shipDeducted ? 'Meesho Price:' : t('dashboard.recommendedPrice')}{' '}
            <strong className="text-base font-extrabold text-slate-900">
              ₹{mainEval.sellingPrice.toLocaleString('en-IN')}
            </strong>
          </span>
          {platform === 'Meesho' && (
            <span className="rounded bg-white border border-slate-200 px-2 py-0.5 text-[10.5px] font-semibold text-slate-700">
              WDRP: ₹{wdrpSolved.recommendedPrice.toLocaleString('en-IN')}
            </span>
          )}
          {solvedMain.denomUncapped <= 0.08 && (
            <span className="rounded bg-amber-50 border border-amber-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
              {t('dashboard.cappedBadge')}
            </span>
          )}
        </div>

        {platform === 'Meesho' && !shipDeducted && (
          <p className="text-[11px] font-medium text-slate-600">
            Buyer App Price: <strong className="text-slate-900">{fmtINR(mainEval.customerAppPrice)}</strong>{' '}
            (₹{mainEval.sellingPrice} + ₹{fwdShipFee} ship) • Delivered Payout:{' '}
            <strong className="text-slate-900">{fmtINR(mainEval.bankPayoutDelivered)}</strong>
          </p>
        )}

        {(platform !== 'Meesho' || shipDeducted) && (
          <p className="text-xs font-medium text-slate-600">
            {t('dashboard.bankPayoutEstLine', {
              payout: fmtINR(mainEval.bankPayoutDelivered),
              fees: fmtINR(mainEval.totalSellerFees),
            })}
          </p>
        )}

        <p className="text-xs font-bold text-emerald-700">
          True Net Profit: +{fmtINR(mainEval.trueProfitPerOrder)}/order ({mainEval.trueMarginPct}%) •{' '}
          <span className="font-semibold text-slate-600">
            Delivered: +{fmtINR(mainEval.deliveredProfit)}
          </span>
        </p>

        <p className="text-[11px] text-slate-500">
          GST: {fmtINR(mainEval.gstDeduction)} • Avg Return Loss/Order: {fmtINR(mainEval.avgReturnLossPerOrder)} ({mainEval.deliveredSharePct}% delivered)
        </p>

        {/* Multi-listing Ladder + Image Optimizer Actions */}
        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/80">
          <button
            type="button"
            onClick={() => setStrategyModal({ open: true, tab: 'ladder' })}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-emerald-300 hover:text-emerald-700 transition-colors"
          >
            <Layers className="h-3.5 w-3.5 text-emerald-600" />
            Price Check & 4 Tiers
          </button>
          <button
            type="button"
            onClick={() => setStrategyModal({ open: true, tab: 'image' })}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-emerald-300 hover:text-emerald-700 transition-colors"
          >
            <ImageIcon className="h-3.5 w-3.5 text-slate-600" />
            12-Variant Image Tool
          </button>
        </div>
      </div>

      <MeeshoStrategyModal
        isOpen={strategyModal.open}
        initialTab={strategyModal.tab}
        onClose={() => setStrategyModal((prev) => ({ ...prev, open: false }))}
        platform={platform}
        wCost={wCost}
        tagCost={tagCost}
        packCost={pCost}
        gstRate={gstRate}
        commRate={commRate}
        closingFee={closingFeeNum}
        shipFee={fwdShipFee}
        shipDeducted={shipDeducted}
        rtoPct={rtoRate}
        dtoPct={dtoRate}
        reverseReturnFee={revFee}
        marginRate={marginRate}
        weightSlab={weightSlab}
      />
    </section>
  );
}
