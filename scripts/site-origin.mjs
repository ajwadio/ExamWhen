const productionOrigin = 'https://examwhen.info';

export function siteOrigin(value, required = false) {
  if (!value && !required) return '';
  if (value !== productionOrigin && value !== productionOrigin+'/') {
    throw Error('Set SITE_URL to '+productionOrigin+' for the production build.');
  }
  return productionOrigin;
}
