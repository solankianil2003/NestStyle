import { useEffect, useMemo, useState } from 'react';
import { Calculator } from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';
import InfoTooltip from '../ui/InfoTooltip';

const PLATFORMS = [
  { id: 'Meesho', defaultComm: 0, defaultFixedFee: 0, hintKey: 'dashboard.calcTipMeesho' },
  { id: 'Flipkart', defaultComm: 0, defaultFixedFee: 65, hintKey: 'dashboard.calcTipFlipkart' },
  { id: 'Amazon', defaultComm: 15, defaultFixedFee: 65, hintKey: 'dashboard.calcTipAmazon' },
];

function round2(n) {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

function fmtINR(value) {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export default function ListingPriceCalculator({ calculatorDefaults }) {
  const { t, tEnum } = useLanguage();
  const defaultBuf = calculatorDefaults?.defaultBufferSettings || {
    packagingCostPerOrder: 7.5,
    returnBufferPct: 12,
    targetMarginPct: 20,
  };
  const products = useMemo(() => calculatorDefaults?.products || [], [calculatorDefaults]);
  const recipes = useMemo(() => calculatorDefaults?.recipes || [], [calculatorDefaults]);

  const [platform, setPlatform] = useState('Meesho');
  const [selectedVariantKey, setSelectedVariantKey] = useState('custom');
  const [wholesaleCost, setWholesaleCost] = useState('170');
  const [extraTagCost, setExtraTagCost] = useState('0');
  const [packingCost, setPackingCost] = useState(String(defaultBuf.packagingCostPerOrder ?? 7.5));
  const [gstPct, setGstPct] = useState('5');
  const [commissionPct, setCommissionPct] = useState('0');
  const [fixedShipFee, setFixedShipFee] = useState('0');
  const [returnBufferPct, setReturnBufferPct] = useState(String(defaultBuf.returnBufferPct ?? 12));
  const [targetMarginPct, setTargetMarginPct] = useState(String(defaultBuf.targetMarginPct ?? 20));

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
    } else {
      setPackingCost(String(defaultBuf.packagingCostPerOrder ?? 7.5));
    }
  }, [platform, recipes, defaultBuf.packagingCostPerOrder]);

  const handlePlatformChange = (platObj) => {
    setPlatform(platObj.id);
    setCommissionPct(String(platObj.defaultComm));
    setFixedShipFee(String(platObj.defaultFixedFee));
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
  const fixedFee = Math.max(0, Number(fixedShipFee) || 0);
  const retBufRate = Math.max(0, Math.min(100, Number(returnBufferPct) || 0));
  const marginRate = Math.max(0, Math.min(80, Number(targetMarginPct) || 0));

  const feeGstMultiplier = 1.18; // Standard 18% GST charged on marketplace fees & shipping
  const baseUnitCost = round2(wCost + tagCost + pCost);
  const returnBufferReserve = round2(baseUnitCost * (retBufRate / 100));
  const fixedFeeWithGst = round2(fixedFee * feeGstMultiplier);
  const requiredNetRevenue = round2(baseUnitCost + fixedFeeWithGst + returnBufferReserve);

  const gstShareOfListing = gstRate / (100 + gstRate);
  const effectiveCommShare = (commRate / 100) * feeGstMultiplier;
  const denom = 1 - effectiveCommShare - gstShareOfListing - marginRate / 100;
  const safeDenom = Math.max(0.08, denom);
  const recommendedListingPrice = Math.ceil(requiredNetRevenue / safeDenom);

  const pctFeeWithGst = round2(recommendedListingPrice * effectiveCommShare);
  const totalMarketplaceCharges = round2(pctFeeWithGst + fixedFeeWithGst);
  const expectedBankSettlement = round2(recommendedListingPrice - totalMarketplaceCharges);
  const gstDeduction = round2(recommendedListingPrice * gstShareOfListing);
  const netProfitDelivered = round2(expectedBankSettlement - gstDeduction - baseUnitCost);
  const netMarginPct =
    recommendedListingPrice > 0
      ? round2((netProfitDelivered / recommendedListingPrice) * 100)
      : 0;

  const activePlatMeta = PLATFORMS.find((p) => p.id === platform) || PLATFORMS[0];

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
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tEnum('platform', plat.id)}
              </button>
            ))}
          </div>
          <span className="text-[10.5px] font-semibold text-emerald-700">
            {t(activePlatMeta.hintKey)}
          </span>
        </div>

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
              {t('dashboard.fixedShipFeeLabel')}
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
            <label className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-slate-500">
              <span>{t('dashboard.rtoPctLabel')}</span>
              <InfoTooltip text={t('tooltips.returnBuffer')} />
            </label>
            <input
              type="number"
              min="0"
              max="100"
              step="1"
              value={returnBufferPct}
              onChange={(e) => setReturnBufferPct(e.target.value)}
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
              max="80"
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
            <span className="text-xs font-bold text-slate-800">{fmtINR(baseUnitCost)}</span>
          </div>
        </div>
      </div>

      {/* Emerald Highlighted Result Strip */}
      <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 tabular-nums space-y-1">
        <div className="flex items-baseline justify-between gap-2 flex-wrap">
          <span className="text-xs font-semibold text-slate-700">
            {t('dashboard.recommendedPrice')}{' '}
            <strong className="text-base font-extrabold text-slate-900">
              ₹{recommendedListingPrice.toLocaleString('en-IN')}
            </strong>
          </span>
          {denom <= 0.08 && (
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
              {t('dashboard.cappedBadge')}
            </span>
          )}
        </div>
        <p className="text-xs font-semibold text-slate-700">
          {t('dashboard.bankPayoutEstLine', {
            payout: fmtINR(expectedBankSettlement),
            fees: fmtINR(totalMarketplaceCharges),
          })}
        </p>
        <p className="text-xs font-bold text-emerald-700">
          {t('dashboard.netProfitPerOrder', {
            amount:
              netProfitDelivered >= 0
                ? `+${fmtINR(netProfitDelivered)}`
                : fmtINR(netProfitDelivered),
            pct: netMarginPct,
          })}
        </p>
        <p className="text-[11px] text-slate-500">
          {t('dashboard.gstAndRtoBreakdown', {
            gst: fmtINR(gstDeduction),
            rto: fmtINR(returnBufferReserve),
          })}
        </p>
      </div>
    </section>
  );
}
