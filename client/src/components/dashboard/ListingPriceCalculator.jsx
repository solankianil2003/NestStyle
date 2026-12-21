import { useEffect, useMemo, useState } from 'react';
import { Calculator, ChevronDown, ChevronUp, Image as ImageIcon, Layers } from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';
import InfoTooltip from '../ui/InfoTooltip';
import { MarketplaceLogo } from '../ui/PlatformBadge';
import { getPlatformButtonTone } from '../../lib/platformStyles';
import ProductThumb from '../ui/ProductThumb';
import {
  evaluateListingEconomics,
  fmtINR,
  solveRecommendedPrice,
} from '../../lib/listingEconomics';
import MeeshoStrategyModal from './MeeshoStrategyModal';
import MuiSelectField, { MuiMenuItem } from '../ui/MuiSelectField';

const PLATFORMS = [
  {
    id: 'Meesho',
    activeCls: 'bg-fuchsia-600 text-white shadow-sm shadow-fuchsia-600/25',
    defaultComm: 0,
    defaultClosingFee: 0,
    defaultShipDeducted: false,
    defaultShipFee: 61,
    hintKey: 'dashboard.calcTipMeesho',
  },
  {
    id: 'Flipkart',
    activeCls: 'bg-blue-600 text-white shadow-sm shadow-blue-600/25',
    defaultComm: 0,
    defaultClosingFee: 18,
    defaultShipDeducted: true,
    defaultShipFee: 65,
    hintKey: 'dashboard.calcTipFlipkart',
  },
  {
    id: 'Amazon',
    activeCls: 'bg-amber-500 text-white shadow-sm shadow-amber-500/25',
    defaultComm: 15,
    defaultClosingFee: 20,
    defaultShipDeducted: true,
    defaultShipFee: 65,
    hintKey: 'dashboard.calcTipAmazon',
  },
];

const MEESHO_SLABS = {
  '0-250g': { label: '0–250g (Light)', tight: 48, loose: 65, returnFee: 135 },
  '250-500g': { label: '250–500g (Track Pant)', tight: 61, loose: 79, returnFee: 155 },
  '500g-1kg': { label: '500g–1kg (Combo/Heavy)', tight: 86, loose: 105, returnFee: 185 },
};

export default function ListingPriceCalculator({
  calculatorDefaults,
  defaultAdvancedOpen = false,
}) {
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

  const [showAdvanced, setShowAdvanced] = useState(defaultAdvancedOpen);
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
  const [shipDeducted, setShipDeducted] = useState(false);
  const [rtoPct, setRtoPct] = useState(String(defaultBuf.returnBufferPct ?? 12));
  const [dtoPct, setDtoPct] = useState('8');
  const [reverseReturnFee, setReverseReturnFee] = useState('155');
  const [targetMarginPct, setTargetMarginPct] = useState(String(defaultBuf.targetMarginPct ?? 20));

  const [weightSlab, setWeightSlab] = useState('250-500g');
  const [imageMode, setImageMode] = useState('tight');
  const [strategyModal, setStrategyModal] = useState({ open: false, tab: 'ladder' });

  useEffect(() => {
    setShowAdvanced(defaultAdvancedOpen);
  }, [defaultAdvancedOpen]);

  const variantOptions = useMemo(() => {
    const list = [];
    for (const p of products) {
      for (const v of p.variants || []) {
        list.push({
          key: `${p._id}:${v._id}`,
          title: p.title,
          imageUrl: p.imageUrl || '',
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

  const activePlatMeta = PLATFORMS.find((p) => p.id === platform) || PLATFORMS[0];
  const currentSlabMeta = MEESHO_SLABS[weightSlab] || MEESHO_SLABS['250-500g'];

  const inputCls =
    'mt-1 block w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/15';

  const splitTotal = Math.max(
    1,
    wCost + tagCost + pCost + mainEval.gstDeduction + mainEval.avgReturnLossPerOrder + Math.max(0, mainEval.trueProfitPerOrder)
  );
  const pctCloth = Math.round(((wCost + tagCost) / splitTotal) * 100);
  const pctPack = Math.round((pCost / splitTotal) * 100);
  const pctReserve = Math.round(
    ((mainEval.gstDeduction + mainEval.avgReturnLossPerOrder) / splitTotal) * 100
  );
  const pctProfit = Math.max(0, 100 - pctCloth - pctPack - pctReserve);

  return (
    <section className="sd-card-hover flex h-full flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5">
      <div>
        <div>
          <h3 className="text-[15px] font-bold text-slate-900 flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-200/80 bg-emerald-50 text-emerald-700">
              <Calculator className="h-3.5 w-3.5 shrink-0" />
            </span>
            {t('dashboard.calculatorTitle')}
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            {showAdvanced ? t('dashboard.calculatorSub') : t('dashboard.calcSimpleHint')}
          </p>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-50/90 p-1">
            {PLATFORMS.map((plat) => {
              const isSelected = platform === plat.id;
              return (
                <button
                  key={plat.id}
                  type="button"
                  onClick={() => handlePlatformChange(plat)}
                  className={`sd-btn-press inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-all ${getPlatformButtonTone(plat.id, isSelected)}`}
                >
                  <MarketplaceLogo platform={plat.id} size="xs" />
                  <span>{tEnum('platform', plat.id)}</span>
                </button>
              );
            })}
          </div>
          {showAdvanced && (
            <span className="text-[11px] font-medium text-slate-500">
              {t(activePlatMeta.hintKey)}
            </span>
          )}
        </div>

        <div className="mt-3 space-y-2.5">
          {variantOptions.length > 0 && (
            <MuiSelectField
              compact
              surface="subtle"
              value={selectedVariantKey}
              onChange={(e) => handleVariantPick(e.target.value)}
              ariaLabel={t('dashboard.pickDesignAria')}
            >
              <MuiMenuItem value="custom">{t('dashboard.customCostEntry')}</MuiMenuItem>
              {variantOptions.map((opt) => (
                <MuiMenuItem key={opt.key} value={opt.key}>
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <ProductThumb imageUrl={opt.imageUrl} title={opt.title} size="xs" zoomable={false} />
                    <span className="truncate">
                      {opt.label} (₹{opt.costPrice}
                      {opt.extraTagPackingCost > 0 ? `+₹${opt.extraTagPackingCost}` : ''})
                    </span>
                  </span>
                </MuiMenuItem>
              ))}
            </MuiSelectField>
          )}

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600">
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
              <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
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
              <label className="block text-[11px] font-semibold text-slate-600">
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
          </div>

          <button
            type="button"
            onClick={() => setShowAdvanced((prev) => !prev)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-900 transition-colors"
          >
            {showAdvanced ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                {t('dashboard.calcHideAdvanced')}
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                {t('dashboard.calcShowAdvanced')}
              </>
            )}
          </button>

          {showAdvanced && (
            <div className="sd-dropdown-enter space-y-2.5 pt-2 border-t border-slate-100">
              {platform === 'Meesho' && (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="w-full sm:w-44">
                      <MuiSelectField
                        compact
                        value={weightSlab}
                        onChange={(e) => handleMeeshoPreset(e.target.value, imageMode)}
                        ariaLabel="Meesho Weight Slab"
                      >
                        {Object.entries(MEESHO_SLABS).map(([key, val]) => (
                          <MuiMenuItem key={key} value={key}>
                            {val.label}
                          </MuiMenuItem>
                        ))}
                      </MuiSelectField>
                    </div>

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

              <div className="grid grid-cols-3 gap-2">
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
                    {platform === 'Meesho' && !shipDeducted
                      ? 'Buyer Ship (₹)'
                      : t('dashboard.fixedShipFeeLabel')}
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
                    RTO %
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
                    Cust Ret %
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
                    Return Fee (₹)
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
                <div className="flex flex-col justify-end pb-1.5 text-right tabular-nums">
                  <span className="text-[10px] font-semibold text-slate-400">
                    {t('dashboard.readyCostShort')}
                  </span>
                  <span className="text-xs font-bold text-slate-800">
                    {fmtINR(mainEval.baseUnitCost)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 tabular-nums space-y-2">
        <div className="flex items-baseline justify-between gap-2 flex-wrap">
          <span className="text-xs font-semibold text-slate-700">
            {t('dashboard.calcSellAt', { platform: tEnum('platform', platform) })}
          </span>
          <div className="flex items-baseline gap-2">
            <strong className="text-2xl font-extrabold tracking-tight text-slate-900">
              ₹{mainEval.sellingPrice.toLocaleString('en-IN')}
            </strong>
            {solvedMain.denomUncapped <= 0.08 && (
              <span className="text-[11px] font-semibold text-amber-700">
                ({t('dashboard.cappedBadge')})
              </span>
            )}
          </div>
        </div>

        <p className="text-xs font-bold text-emerald-700">
          {t('dashboard.calcYouKeep', { profit: fmtINR(mainEval.trueProfitPerOrder) })}
        </p>

        <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
          <div
            className="h-full bg-slate-600 transition-all duration-300"
            style={{ width: `${pctCloth}%` }}
            title={`Cloth: ${fmtINR(wCost + tagCost)}`}
          />
          <div
            className="h-full bg-slate-400 transition-all duration-300"
            style={{ width: `${pctPack}%` }}
            title={`Packing: ${fmtINR(pCost)}`}
          />
          <div
            className="h-full bg-amber-400 transition-all duration-300"
            style={{ width: `${pctReserve}%` }}
            title={`GST & Return Reserve: ${fmtINR(mainEval.gstDeduction + mainEval.avgReturnLossPerOrder)}`}
          />
          <div
            className="h-full bg-emerald-600 transition-all duration-300"
            style={{ width: `${pctProfit}%` }}
            title={`Your Profit: ${fmtINR(mainEval.trueProfitPerOrder)}`}
          />
        </div>

        {platform === 'Meesho' && !shipDeducted ? (
          <p className="text-[11px] text-slate-600">
            {t('dashboard.calcBuyerPays', {
              appPrice: fmtINR(mainEval.customerAppPrice),
              sellPrice: fmtINR(mainEval.sellingPrice),
              ship: fmtINR(fwdShipFee),
            })}
          </p>
        ) : (
          <p className="text-[11px] text-slate-600">
            {t('dashboard.bankPayoutEstLine', {
              payout: fmtINR(mainEval.bankPayoutDelivered),
              fees: fmtINR(mainEval.totalSellerFees),
            })}
          </p>
        )}

        <p className="text-[11px] text-slate-500">
          {t('dashboard.calcCostSplit', {
            cloth: fmtINR(wCost + tagCost),
            pack: fmtINR(pCost),
            reserve: fmtINR(mainEval.gstDeduction + mainEval.avgReturnLossPerOrder),
          })}
        </p>

        <div className="grid grid-cols-2 gap-2 pt-1.5">
          <button
            type="button"
            onClick={() => setStrategyModal({ open: true, tab: 'ladder' })}
            className="sd-btn-press inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-semibold text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/60 hover:text-emerald-800 transition-colors"
          >
            <Layers className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            <span className="truncate">{t('dashboard.calcPriceToolsBtn')}</span>
          </button>
          <button
            type="button"
            onClick={() => setStrategyModal({ open: true, tab: 'image' })}
            className="sd-btn-press inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-semibold text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/60 hover:text-emerald-800 transition-colors"
          >
            <ImageIcon className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            <span className="truncate">{t('dashboard.calcPhotoToolBtn')}</span>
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
