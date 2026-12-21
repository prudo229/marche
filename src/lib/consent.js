const KEY = 'jdm-consent-audience';
export function getConsent() {
  const v = localStorage.getItem(KEY);
  return v === null ? null : v === '1';
}
export function setConsent(v) {
  localStorage.setItem(KEY, v ? '1' : '0');
  window.dispatchEvent(new Event('jdm-consent-change'));
}
export const openConsent = () => window.dispatchEvent(new Event('jdm-open-consent'));
