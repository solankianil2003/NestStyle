export function getPlatformButtonTone(platform, active) {
  if (!active) {
    return 'border-slate-200/90 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50';
  }
  switch (platform) {
    case 'Meesho':
      return 'border-fuchsia-600 bg-gradient-to-r from-fuchsia-700 via-pink-600 to-fuchsia-600 text-white shadow-sm shadow-fuchsia-600/25';
    case 'Flipkart':
      return 'border-blue-600 bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/25';
    case 'Amazon':
      return 'border-slate-800 bg-gradient-to-r from-slate-900 via-slate-800 to-amber-700 text-white shadow-sm shadow-amber-700/20';
    case 'Offline/Other':
      return 'border-teal-600 bg-gradient-to-r from-teal-600 to-emerald-600 text-white shadow-sm shadow-teal-600/25';
    default:
      return 'border-emerald-600 bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm shadow-emerald-600/25';
  }
}
